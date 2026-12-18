import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DailyLog, ProgressState, SupabaseConfig, WordItem } from '../types/vocab';

export interface SyncPayload {
  words: WordItem[];
  progressMap: Record<string, ProgressState>;
  dailyLogs: Record<string, DailyLog>;
}

export interface SyncResult {
  merged: SyncPayload;
  pushedWords: number;
  pulledWords: number;
  pushedProgress: number;
  pulledProgress: number;
  syncedAt: number;
}

export const SUPABASE_SQL_SCHEMA = `-- 在 Supabase 控制台 -> SQL Editor 中粘贴以下语句并点击 Run 即可完成建表
create table if not exists vocab_sync_buckets (
  sync_code text primary key,
  words_json jsonb not null default '[]'::jsonb,
  progress_json jsonb not null default '{}'::jsonb,
  logs_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 开启行级安全并允许持个人同步口令的客户端读写
alter table vocab_sync_buckets enable row level security;

drop policy if exists "allow_sync_bucket_all" on vocab_sync_buckets;
create policy "allow_sync_bucket_all"
  on vocab_sync_buckets
  for all
  using (true)
  with check (true);
`;

let cachedClient: { key: string; client: SupabaseClient } | null = null;

function getClient(config: SupabaseConfig): SupabaseClient {
  const cacheKey = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedClient.key === cacheKey) {
    return cachedClient.client;
  }
  const client = createClient(config.url.trim(), config.anonKey.trim());
  cachedClient = { key: cacheKey, client };
  return client;
}

export function isSupabaseConfigured(config: SupabaseConfig): boolean {
  return Boolean(config.url?.trim() && config.anonKey?.trim() && config.syncCode?.trim());
}

/**
 * Bidirectional LWW (Last-Write-Wins) merge between local data and cloud bucket.
 * Ensures phone and desktop updates (new words, edited notes, review progress, daily logs)
 * never overwrite each other.
 */
export async function syncWithSupabase(
  config: SupabaseConfig,
  local: SyncPayload
): Promise<SyncResult> {
  if (!isSupabaseConfigured(config)) {
    throw new Error('请先在设置页填写 Supabase URL、Anon Key 和个人同步口令');
  }

  const client = getClient(config);
  const syncCode = config.syncCode.trim();

  const { data: remoteRow, error: fetchError } = await client
    .from('vocab_sync_buckets')
    .select('words_json, progress_json, logs_json')
    .eq('sync_code', syncCode)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`拉取云端数据失败：${fetchError.message}`);
  }

  const remoteWords: WordItem[] = Array.isArray(remoteRow?.words_json) ? remoteRow.words_json : [];
  const remoteProgress: Record<string, ProgressState> =
    remoteRow?.progress_json && typeof remoteRow.progress_json === 'object' ? remoteRow.progress_json : {};
  const remoteLogs: Record<string, DailyLog> =
    remoteRow?.logs_json && typeof remoteRow.logs_json === 'object' ? remoteRow.logs_json : {};

  // 1. Merge Words by id (keep newer updatedAt)
  const wordMap = new Map<string, WordItem>();
  let pulledWords = 0;
  let pushedWords = 0;

  for (const w of local.words) {
    wordMap.set(w.id, w);
  }
  for (const rw of remoteWords) {
    const lw = wordMap.get(rw.id);
    if (!lw) {
      wordMap.set(rw.id, rw);
      pulledWords++;
    } else if ((rw.updatedAt || 0) > (lw.updatedAt || 0)) {
      wordMap.set(rw.id, rw);
      pulledWords++;
    } else if ((lw.updatedAt || 0) > (rw.updatedAt || 0)) {
      pushedWords++;
    }
  }
  for (const lw of local.words) {
    if (!remoteWords.some((rw) => rw.id === lw.id)) {
      pushedWords++;
    }
  }

  // 2. Merge Progress by wordId (keep newer updatedAt)
  const mergedProgress: Record<string, ProgressState> = { ...local.progressMap };
  let pulledProgress = 0;
  let pushedProgress = 0;

  for (const [wordId, rp] of Object.entries(remoteProgress)) {
    const lp = mergedProgress[wordId];
    if (!lp || (rp.updatedAt || 0) > (lp.updatedAt || 0)) {
      mergedProgress[wordId] = rp;
      pulledProgress++;
    } else if ((lp.updatedAt || 0) > (rp.updatedAt || 0)) {
      pushedProgress++;
    }
  }
  for (const wordId of Object.keys(local.progressMap)) {
    if (!remoteProgress[wordId]) {
      pushedProgress++;
    }
  }

  // 3. Merge Daily Logs (keep max counts per date so offline reviews on two devices don't shrink)
  const mergedLogs: Record<string, DailyLog> = { ...local.dailyLogs };
  for (const [date, rl] of Object.entries(remoteLogs)) {
    const ll = mergedLogs[date];
    if (!ll) {
      mergedLogs[date] = rl;
    } else {
      mergedLogs[date] = {
        date,
        reviewedCount: Math.max(ll.reviewedCount, rl.reviewedCount),
        forgotCount: Math.max(ll.forgotCount, rl.forgotCount),
        newCount: Math.max(ll.newCount, rl.newCount),
      };
    }
  }

  const mergedWords = Array.from(wordMap.values());

  // 4. Push merged snapshot back to Supabase
  const { error: upsertError } = await client.from('vocab_sync_buckets').upsert(
    {
      sync_code: syncCode,
      words_json: mergedWords,
      progress_json: mergedProgress,
      logs_json: mergedLogs,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'sync_code' }
  );

  if (upsertError) {
    throw new Error(`上传云端数据失败：${upsertError.message}`);
  }

  return {
    merged: {
      words: mergedWords,
      progressMap: mergedProgress,
      dailyLogs: mergedLogs,
    },
    pushedWords,
    pulledWords,
    pushedProgress,
    pulledProgress,
    syncedAt: Date.now(),
  };
}
