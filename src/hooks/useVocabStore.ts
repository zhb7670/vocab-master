import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import seedRaw from '../data/seedData.json';
import type {
  DailyLog,
  GistConfig,
  ProgressState,
  ReadingPassage,
  RelatedWord,
  ReviewRating,
  SupabaseConfig,
  UserSettings,
  WordItem,
} from '../types/vocab';
import { isGistConfigured, syncWithGitHubGist } from '../utils/gistSync';
import { consumeMagicSyncFromHash } from '../utils/magicLink';
import { parseVocabMarkdown } from '../utils/markdownParser';
import { getTodayDateStr, isStubbornWord, scheduleNextReview } from '../utils/srs';
import { isSupabaseConfigured, syncWithSupabase } from '../utils/supabaseSync';

const KEYS = {
  WORDS: 'vocabflow_words_v1',
  PASSAGES: 'vocabflow_passages_v1',
  PROGRESS: 'vocabflow_progress_v1',
  LOGS: 'vocabflow_logs_v1',
  SETTINGS: 'vocabflow_settings_v1',
  GIST: 'vocabflow_gist_v1',
  SUPABASE: 'vocabflow_supabase_v1',
  LAST_SYNC: 'vocabflow_last_sync_v1',
};

const DEFAULT_SETTINGS: UserSettings = {
  defaultAccent: 'us',
  autoPlayAudio: true,
  dailyNewLimit: 15,
  dailyReviewLimit: 80,
  showPhoneticOnFront: true,
};

const ENV_SUPABASE: SupabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL || '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  syncCode: '',
};

const SEED_DATA = seedRaw as { words: WordItem[]; passages: ReadingPassage[] };

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useVocabStore() {
  const [words, setWords] = useState<WordItem[]>(() => {
    const saved = loadJson<WordItem[] | null>(KEYS.WORDS, null);
    if (saved && saved.length > 0) return saved;
    return SEED_DATA.words;
  });

  const [passages, setPassages] = useState<ReadingPassage[]>(() => {
    const saved = loadJson<ReadingPassage[] | null>(KEYS.PASSAGES, null);
    if (saved && saved.length > 0) return saved;
    return SEED_DATA.passages;
  });

  const [progressMap, setProgressMap] = useState<Record<string, ProgressState>>(() =>
    loadJson<Record<string, ProgressState>>(KEYS.PROGRESS, {})
  );

  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLog>>(() =>
    loadJson<Record<string, DailyLog>>(KEYS.LOGS, {})
  );

  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<UserSettings>>(KEYS.SETTINGS, {}),
  }));

  const [magicImported, setMagicImported] = useState(false);

  // Consume one-click magic sync link (#sync=...) once on startup
  const magicStartupRef = useRef<ReturnType<typeof consumeMagicSyncFromHash> | undefined>(undefined);
  if (magicStartupRef.current === undefined) {
    magicStartupRef.current = consumeMagicSyncFromHash();
  }

  const [gistConfig, setGistConfig] = useState<GistConfig>(() => {
    const saved = loadJson<GistConfig>(KEYS.GIST, { token: '', gistId: '' });
    if (magicStartupRef.current?.gist) {
      return magicStartupRef.current.gist;
    }
    return saved;
  });

  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => {
    const saved = loadJson<Partial<SupabaseConfig>>(KEYS.SUPABASE, {});
    if (magicStartupRef.current?.supabase) {
      return magicStartupRef.current.supabase;
    }
    return {
      url: saved.url || ENV_SUPABASE.url,
      anonKey: saved.anonKey || ENV_SUPABASE.anonKey,
      syncCode: saved.syncCode || '',
    };
  });

  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() =>
    loadJson<number>(KEYS.LAST_SYNC, 0)
  );
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [gistStatus, setGistStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [gistMessage, setGistMessage] = useState<string>('');
  const [supabaseStatus, setSupabaseStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [supabaseMessage, setSupabaseMessage] = useState<string>('');

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(KEYS.WORDS, JSON.stringify(words));
  }, [words]);

  useEffect(() => {
    localStorage.setItem(KEYS.PASSAGES, JSON.stringify(passages));
  }, [passages]);

  useEffect(() => {
    localStorage.setItem(KEYS.PROGRESS, JSON.stringify(progressMap));
  }, [progressMap]);

  useEffect(() => {
    localStorage.setItem(KEYS.LOGS, JSON.stringify(dailyLogs));
  }, [dailyLogs]);

  useEffect(() => {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(KEYS.GIST, JSON.stringify(gistConfig));
  }, [gistConfig]);

  useEffect(() => {
    localStorage.setItem(KEYS.SUPABASE, JSON.stringify(supabaseConfig));
  }, [supabaseConfig]);

  useEffect(() => {
    if (lastSyncedAt) {
      localStorage.setItem(KEYS.LAST_SYNC, JSON.stringify(lastSyncedAt));
    }
  }, [lastSyncedAt]);

  // Keep latest snapshot in ref for debounced background sync
  const latestRef = useRef({ words, passages, progressMap, dailyLogs, gistConfig, supabaseConfig });
  latestRef.current = { words, passages, progressMap, dailyLogs, gistConfig, supabaseConfig };

  const syncTimerRef = useRef<number | null>(null);

  const triggerSync = useCallback(
    async (
      target: 'all' | 'github' | 'supabase' = 'all',
      overrideGist?: GistConfig,
      overrideSupabase?: SupabaseConfig
    ) => {
      const gCfg = overrideGist ?? latestRef.current.gistConfig;
      const sCfg = overrideSupabase ?? latestRef.current.supabaseConfig;

      const runGithub = (target === 'all' || target === 'github') && isGistConfigured(gCfg);
      const runSupabase = (target === 'all' || target === 'supabase') && isSupabaseConfigured(sCfg);

      if (!runGithub && !runSupabase) {
        if (target === 'github') {
          setGistStatus('error');
          setGistMessage('请先填写 GitHub Personal Access Token');
        } else if (target === 'supabase') {
          setSupabaseStatus('error');
          setSupabaseMessage('请先完整填写 Supabase URL、Anon Key 和个人同步口令');
        }
        return null;
      }

      setSyncStatus('syncing');
      setSyncMessage('正在云端同步...');

      let curWords = latestRef.current.words;
      let curPassages = latestRef.current.passages;
      let curProgress = latestRef.current.progressMap;
      let curLogs = latestRef.current.dailyLogs;

      let anySuccess = false;
      const summaryParts: string[] = [];

      // 1. Sync GitHub Secret Gist
      if (runGithub) {
        setGistStatus('syncing');
        setGistMessage('正在连接 GitHub 私有 Gist...');
        try {
          const res = await syncWithGitHubGist(gCfg, {
            words: curWords,
            passages: curPassages,
            progressMap: curProgress,
            dailyLogs: curLogs,
          });
          curWords = res.merged.words;
          curPassages = res.merged.passages;
          curProgress = res.merged.progressMap;
          curLogs = res.merged.dailyLogs;
          if (res.gistId && res.gistId !== gCfg.gistId) {
            setGistConfig((prev) => ({ ...prev, gistId: res.gistId }));
          }
          setGistStatus('success');
          setGistMessage(
            `GitHub 同步成功（拉取 ${res.pulledWords} 词 / ${res.pulledProgress} 条复习进度）`
          );
          summaryParts.push('GitHub 成功');
          anySuccess = true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'GitHub 同步失败';
          setGistStatus('error');
          setGistMessage(msg);
          summaryParts.push('GitHub 失败');
        }
      }

      // 2. Sync Supabase (uses latest merged snapshot so both clouds stay identical!)
      if (runSupabase) {
        setSupabaseStatus('syncing');
        setSupabaseMessage('正在连接 Supabase 数据库...');
        try {
          const res = await syncWithSupabase(sCfg, {
            words: curWords,
            progressMap: curProgress,
            dailyLogs: curLogs,
          });
          curWords = res.merged.words;
          curProgress = res.merged.progressMap;
          curLogs = res.merged.dailyLogs;
          setSupabaseStatus('success');
          setSupabaseMessage(
            `Supabase 同步成功（拉取 ${res.pulledWords} 词 / ${res.pulledProgress} 条复习进度）`
          );
          summaryParts.push('Supabase 成功');
          anySuccess = true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Supabase 同步失败';
          setSupabaseStatus('error');
          setSupabaseMessage(msg);
          summaryParts.push('Supabase 失败');
        }
      }

      if (anySuccess) {
        setWords(curWords);
        setPassages(curPassages);
        setProgressMap(curProgress);
        setDailyLogs(curLogs);
        setLastSyncedAt(Date.now());
        setSyncStatus('success');
        setSyncMessage(summaryParts.join(' · '));
      } else {
        setSyncStatus('error');
        setSyncMessage(summaryParts.join(' · ') || '同步失败');
      }

      return anySuccess;
    },
    []
  );

  const scheduleAutoSync = useCallback(() => {
    if (
      !isGistConfigured(latestRef.current.gistConfig) &&
      !isSupabaseConfigured(latestRef.current.supabaseConfig)
    ) {
      return;
    }
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      triggerSync('all');
    }, 2500);
  }, [triggerSync]);

  // Initial sync on app load if configured (including magic link auto-import)
  useEffect(() => {
    if (magicStartupRef.current) {
      setMagicImported(true);
      window.setTimeout(() => setMagicImported(false), 6000);
    }
    if (isGistConfigured(gistConfig) || isSupabaseConfigured(supabaseConfig)) {
      triggerSync('all', gistConfig, supabaseConfig);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recordReview = useCallback(
    (wordId: string, rating: ReviewRating) => {
      const now = Date.now();
      const today = getTodayDateStr();

      setProgressMap((prev) => {
        const cur = prev[wordId];
        const isNew = !cur || cur.status === 'new';
        const next = scheduleNextReview(cur, wordId, rating, now);

        setDailyLogs((prevLogs) => {
          const log = prevLogs[today] || {
            date: today,
            reviewedCount: 0,
            forgotCount: 0,
            newCount: 0,
          };
          return {
            ...prevLogs,
            [today]: {
              date: today,
              reviewedCount: log.reviewedCount + 1,
              forgotCount: log.forgotCount + (rating === 1 ? 1 : 0),
              newCount: log.newCount + (isNew ? 1 : 0),
            },
          };
        });

        return { ...prev, [wordId]: next };
      });

      scheduleAutoSync();
    },
    [scheduleAutoSync]
  );

  const upsertWord = useCallback(
    (item: Omit<WordItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const now = Date.now();
      const id =
        item.id ||
        `w-${item.word
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')}-${now.toString(36).slice(-4)}`;

      setWords((prev) => {
        const idx = prev.findIndex((w) => w.id === id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...prev[idx], ...item, id, updatedAt: now };
          return next;
        }
        return [{ ...item, id, createdAt: now, updatedAt: now }, ...prev];
      });
      scheduleAutoSync();
    },
    [scheduleAutoSync]
  );

  const promoteRelatedWord = useCallback(
    (rel: RelatedWord, parentCategory: string) => {
      const exists = words.some((w) => w.word.toLowerCase() === rel.word.toLowerCase());
      if (exists) return false;
      upsertWord({
        word: rel.word,
        category: parentCategory,
        phoneticUs: rel.phonetic,
        phoneticUk: rel.phonetic,
        meaning: rel.info || '由变形/相关词加入',
        examples: rel.examples || [],
        relatedWords: [],
        collocations: [],
        similarWords: [],
        tips: [],
      });
      return true;
    },
    [words, upsertWord]
  );

  const deleteWord = useCallback(
    (wordId: string) => {
      setWords((prev) => prev.filter((w) => w.id !== wordId));
      setProgressMap((prev) => {
        const next = { ...prev };
        delete next[wordId];
        return next;
      });
      scheduleAutoSync();
    },
    [scheduleAutoSync]
  );

  const importMarkdown = useCallback(
    (mdText: string, defaultCategory = '自定义导入') => {
      const parsed = parseVocabMarkdown(mdText, defaultCategory);
      if (parsed.words.length === 0 && parsed.passages.length === 0) {
        return { added: 0, updated: 0, addedPassages: 0 };
      }

      let added = 0;
      let updated = 0;
      let addedPassages = 0;
      const now = Date.now();

      if (parsed.words.length > 0) {
        setWords((prev) => {
          const byLower = new Map(prev.map((w) => [w.word.toLowerCase(), w]));
          for (const incoming of parsed.words) {
            const key = incoming.word.toLowerCase();
            const existing = byLower.get(key);
            if (existing) {
              byLower.set(key, {
                ...existing,
                ...incoming,
                id: existing.id,
                createdAt: existing.createdAt,
                updatedAt: now,
              });
              updated++;
            } else {
              byLower.set(key, { ...incoming, createdAt: now, updatedAt: now });
              added++;
            }
          }
          return Array.from(byLower.values());
        });
      }

      if (parsed.passages.length > 0) {
        setPassages((prev) => {
          const byTitle = new Map(prev.map((p) => [p.title.trim(), p]));
          for (const incoming of parsed.passages) {
            if (!byTitle.has(incoming.title.trim())) {
              byTitle.set(incoming.title.trim(), incoming);
              addedPassages++;
            } else {
              byTitle.set(incoming.title.trim(), incoming);
            }
          }
          return Array.from(byTitle.values());
        });
      }

      scheduleAutoSync();
      return { added, updated, addedPassages };
    },
    [scheduleAutoSync]
  );

  const exportBackupJson = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      words,
      progressMap,
      dailyLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocabflow-backup-${getTodayDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [words, progressMap, dailyLogs]);

  const importBackupJson = useCallback(
    (jsonText: string) => {
      const data = JSON.parse(jsonText);
      if (Array.isArray(data.words)) setWords(data.words);
      if (data.progressMap && typeof data.progressMap === 'object') setProgressMap(data.progressMap);
      if (data.dailyLogs && typeof data.dailyLogs === 'object') setDailyLogs(data.dailyLogs);
      scheduleAutoSync();
    },
    [scheduleAutoSync]
  );

  // Derived statistics
  const stats = useMemo(() => {
    const now = Date.now();
    const today = getTodayDateStr();
    const todayLog = dailyLogs[today] || { date: today, reviewedCount: 0, forgotCount: 0, newCount: 0 };

    let mastered = 0;
    let learning = 0;
    let dueCount = 0;
    let stubbornCount = 0;
    let newCount = 0;

    for (const w of words) {
      const p = progressMap[w.id];
      if (!p || p.status === 'new') {
        newCount++;
      } else {
        if (p.status === 'mastered') mastered++;
        else learning++;
        if (p.dueAt <= now) dueCount++;
        if (isStubbornWord(p)) stubbornCount++;
      }
    }

    // Calculate streak
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 365; i++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${d}`;
      const log = dailyLogs[key];
      if (log && log.reviewedCount > 0) {
        streak++;
      } else if (i > 0) {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    const categories = Array.from(new Set(words.map((w) => w.category)));

    return {
      totalWords: words.length,
      mastered,
      learning,
      newCount,
      dueCount,
      stubbornCount,
      todayReviewed: todayLog.reviewedCount,
      todayForgot: todayLog.forgotCount,
      todayNew: todayLog.newCount,
      streak,
      categories,
    };
  }, [words, progressMap, dailyLogs]);

  return {
    words,
    passages,
    progressMap,
    dailyLogs,
    settings,
    setSettings,
    gistConfig,
    setGistConfig,
    supabaseConfig,
    setSupabaseConfig,
    lastSyncedAt,
    syncStatus,
    syncMessage,
    gistStatus,
    gistMessage,
    supabaseStatus,
    supabaseMessage,
    stats,
    recordReview,
    upsertWord,
    promoteRelatedWord,
    deleteWord,
    importMarkdown,
    exportBackupJson,
    importBackupJson,
    triggerSync,
    magicImported,
    isCloudEnabled: isGistConfigured(gistConfig) || isSupabaseConfigured(supabaseConfig),
    isDualCloud: isGistConfigured(gistConfig) && isSupabaseConfigured(supabaseConfig),
  };
}
