import type { DailyLog, GistConfig, ProgressState, ReadingPassage, WordItem } from '../types/vocab';

export interface GistSyncPayload {
  words: WordItem[];
  passages: ReadingPassage[];
  progressMap: Record<string, ProgressState>;
  dailyLogs: Record<string, DailyLog>;
}

export interface GistSyncResult {
  merged: GistSyncPayload;
  gistId: string;
  pushedWords: number;
  pulledWords: number;
  pushedProgress: number;
  pulledProgress: number;
  syncedAt: number;
}

const GIST_FILENAME = 'vocabflow-sync.json';
const GIST_DESCRIPTION = '[VocabFlow Cloud Sync] 个人记词本私有同步数据（请勿删除）';

export const GITHUB_TOKEN_CREATE_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=VocabFlow%20Sync';

export function isGistConfigured(config: GistConfig): boolean {
  return Boolean(config.token?.trim());
}

function githubHeaders(token: string) {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

interface GitHubGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistItem {
  id: string;
  description?: string;
  files?: Record<string, GitHubGistFile>;
}

async function fetchGistById(token: string, gistId: string): Promise<GitHubGistItem | null> {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: githubHeaders(token),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`读取 GitHub Gist 失败 (${res.status}): ${errText.slice(0, 120)}`);
  }
  return (await res.json()) as GitHubGistItem;
}

async function findVocabFlowGist(token: string): Promise<GitHubGistItem | null> {
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    headers: githubHeaders(token),
  });
  if (res.status === 401) {
    throw new Error('GitHub Token 无效或已过期，请检查是否完整复制且勾选了 gist 权限');
  }
  if (!res.ok) {
    throw new Error(`查询 GitHub Gist 列表失败 (${res.status})`);
  }
  const list = (await res.json()) as GitHubGistItem[];
  const found = list.find(
    (g) => Boolean(g.files?.[GIST_FILENAME]) || (g.description || '').includes('[VocabFlow Cloud Sync]')
  );
  if (!found) return null;
  return fetchGistById(token, found.id);
}

async function readGistPayload(token: string, gist: GitHubGistItem): Promise<Partial<GistSyncPayload>> {
  const file = gist.files?.[GIST_FILENAME];
  if (!file) return {};

  let content = file.content || '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, {
      headers: { Authorization: `Bearer ${token.trim()}` },
    });
    if (rawRes.ok) {
      content = await rawRes.text();
    }
  }
  if (!content.trim()) return {};
  try {
    return JSON.parse(content) as Partial<GistSyncPayload>;
  } catch {
    return {};
  }
}

function mergePayloads(local: GistSyncPayload, remote: Partial<GistSyncPayload>) {
  const remoteWords = Array.isArray(remote.words) ? remote.words : [];
  const remotePassages = Array.isArray(remote.passages) ? remote.passages : [];
  const remoteProgress =
    remote.progressMap && typeof remote.progressMap === 'object' ? remote.progressMap : {};
  const remoteLogs =
    remote.dailyLogs && typeof remote.dailyLogs === 'object' ? remote.dailyLogs : {};

  // 1. Merge words (LWW by updatedAt)
  const wordMap = new Map<string, WordItem>();
  let pulledWords = 0;
  let pushedWords = 0;

  for (const w of local.words) wordMap.set(w.id, w);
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
    if (!remoteWords.some((rw) => rw.id === lw.id)) pushedWords++;
  }

  // 2. Merge passages by title
  const passageMap = new Map<string, ReadingPassage>();
  for (const p of local.passages) passageMap.set(p.title.trim(), p);
  for (const rp of remotePassages) {
    if (!passageMap.has(rp.title.trim())) {
      passageMap.set(rp.title.trim(), rp);
    }
  }

  // 3. Merge progressMap (LWW by updatedAt)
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
    if (!remoteProgress[wordId]) pushedProgress++;
  }

  // 4. Merge dailyLogs (max per day)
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

  return {
    merged: {
      words: Array.from(wordMap.values()),
      passages: Array.from(passageMap.values()),
      progressMap: mergedProgress,
      dailyLogs: mergedLogs,
    },
    pushedWords,
    pulledWords,
    pushedProgress,
    pulledProgress,
  };
}

/**
 * Bidirectional sync using the user's own GitHub Secret (Private) Gist.
 * Automatically discovers existing VocabFlow Gist or creates one on first run.
 */
export async function syncWithGitHubGist(
  config: GistConfig,
  local: GistSyncPayload
): Promise<GistSyncResult> {
  const token = config.token?.trim();
  if (!token) {
    throw new Error('请先填写 GitHub Personal Access Token（需勾选 gist 权限）');
  }

  let gist: GitHubGistItem | null = null;
  if (config.gistId?.trim()) {
    gist = await fetchGistById(token, config.gistId.trim());
  }
  if (!gist) {
    gist = await findVocabFlowGist(token);
  }

  const remotePayload = gist ? await readGistPayload(token, gist) : {};
  const { merged, pushedWords, pulledWords, pushedProgress, pulledProgress } = mergePayloads(
    local,
    remotePayload
  );

  const serialized = JSON.stringify(
    {
      version: 1,
      updatedAt: new Date().toISOString(),
      ...merged,
    },
    null,
    2
  );

  let finalGistId = gist?.id || '';

  if (gist) {
    const patchRes = await fetch(`https://api.github.com/gists/${gist.id}`, {
      method: 'PATCH',
      headers: githubHeaders(token),
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        files: {
          [GIST_FILENAME]: {
            content: serialized,
          },
        },
      }),
    });
    if (!patchRes.ok) {
      throw new Error(`更新 GitHub 私有 Gist 失败 (${patchRes.status})`);
    }
  } else {
    const createRes = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: githubHeaders(token),
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: serialized,
          },
        },
      }),
    });
    if (!createRes.ok) {
      throw new Error(`创建 GitHub 私有 Gist 失败 (${createRes.status})，请确认 Token 勾选了 gist 权限`);
    }
    const created = (await createRes.json()) as GitHubGistItem;
    finalGistId = created.id;
  }

  return {
    merged,
    gistId: finalGistId,
    pushedWords,
    pulledWords,
    pushedProgress,
    pulledProgress,
    syncedAt: Date.now(),
  };
}
