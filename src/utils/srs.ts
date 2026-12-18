import type { ProgressState, ReviewRating, WordItem } from '../types/vocab';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export function createInitialProgress(wordId: string): ProgressState {
  return {
    wordId,
    reps: 0,
    lapses: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    dueAt: 0,
    lastReviewedAt: 0,
    status: 'new',
    updatedAt: 0,
  };
}

/**
 * Adaptive Spaced Repetition Scheduler (SM-2 + FSRS-inspired forgetting curve tuning)
 * Rating:
 * 1 = 忘了 (Again) -> reset reps, +1 lapse, review again in 10 minutes
 * 2 = 模糊 (Hard)  -> small interval step, slight ease decrease
 * 3 = 记得 (Good)  -> standard exponential interval growth
 * 4 = 秒懂 (Easy)  -> accelerated interval growth & ease boost
 */
export function scheduleNextReview(
  current: ProgressState | undefined,
  wordId: string,
  rating: ReviewRating,
  now = Date.now()
): ProgressState {
  const prev = current ?? createInitialProgress(wordId);
  let { reps, lapses, easeFactor, intervalDays } = prev;

  let dueAt = now;
  let status: ProgressState['status'] = prev.status;

  if (rating === 1) {
    // Forgot: immediate short-term relearning (10 minutes)
    reps = 0;
    lapses += 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    intervalDays = 0;
    dueAt = now + 10 * MINUTE_MS;
    status = 'learning';
  } else if (rating === 2) {
    // Hard
    easeFactor = Math.max(1.3, Number((easeFactor - 0.12).toFixed(2)));
    if (reps === 0) {
      intervalDays = 0.5; // 12 hours
      dueAt = now + 12 * 60 * MINUTE_MS;
      status = 'learning';
    } else {
      intervalDays = Math.max(1, Number((intervalDays * 1.2).toFixed(1)));
      dueAt = now + intervalDays * DAY_MS;
      status = intervalDays >= 21 ? 'mastered' : 'review';
    }
    reps += 1;
  } else if (rating === 3) {
    // Good
    if (reps === 0) {
      intervalDays = 1;
    } else if (reps === 1) {
      intervalDays = 3;
    } else if (reps === 2) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
    reps += 1;
    dueAt = now + intervalDays * DAY_MS;
    status = intervalDays >= 21 ? 'mastered' : 'review';
  } else {
    // Easy (rating === 4)
    easeFactor = Math.min(3.0, Number((easeFactor + 0.15).toFixed(2)));
    if (reps === 0) {
      intervalDays = 4;
    } else if (reps === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(4, Math.round(intervalDays * easeFactor * 1.3));
    }
    reps += 1;
    dueAt = now + intervalDays * DAY_MS;
    status = intervalDays >= 21 ? 'mastered' : 'review';
  }

  return {
    wordId,
    reps,
    lapses,
    easeFactor,
    intervalDays,
    dueAt,
    lastReviewedAt: now,
    status,
    updatedAt: now,
  };
}

export function previewIntervalLabel(
  current: ProgressState | undefined,
  wordId: string,
  rating: ReviewRating
): string {
  const next = scheduleNextReview(current, wordId, rating, 0);
  if (rating === 1) return '10分钟';
  if (next.intervalDays < 1) return `${Math.round(next.intervalDays * 24)}小时`;
  if (next.intervalDays < 30) return `${Math.round(next.intervalDays)}天`;
  const months = (next.intervalDays / 30).toFixed(1);
  return `${months}个月`;
}

export function isStubbornWord(progress?: ProgressState): boolean {
  if (!progress) return false;
  return progress.lapses >= 2 && progress.status !== 'mastered';
}

export interface StudyQueueOptions {
  category?: string; // 'ALL' | 'STUBBORN' | specific category
  dailyNewLimit: number;
  dailyReviewLimit: number;
  todayNewCount: number;
  onlyConfusable?: boolean;
  forceExtraBatch?: boolean;
  now?: number;
}

export function buildStudyQueue(
  words: WordItem[],
  progressMap: Record<string, ProgressState>,
  options: StudyQueueOptions
): WordItem[] {
  const now = options.now ?? Date.now();
  let pool = words;

  if (options.onlyConfusable) {
    pool = pool.filter((w) => w.similarWords.length > 0);
  }

  if (options.category && options.category !== 'ALL') {
    if (options.category === 'STUBBORN') {
      pool = pool.filter((w) => isStubbornWord(progressMap[w.id]));
    } else {
      pool = pool.filter((w) => w.category === options.category);
    }
  }

  // 1. Due cards (learning or review where dueAt <= now), sorted by most overdue / most lapses first
  const dueCards = pool
    .filter((w) => {
      const p = progressMap[w.id];
      return p && p.status !== 'new' && p.dueAt <= now;
    })
    .sort((a, b) => {
      const pa = progressMap[a.id];
      const pb = progressMap[b.id];
      if (pa.status === 'learning' && pb.status !== 'learning') return -1;
      if (pb.status === 'learning' && pa.status !== 'learning') return 1;
      return pa.dueAt - pb.dueAt;
    })
    .slice(0, options.dailyReviewLimit);

  // 2. New cards (never reviewed yet)
  const remainingNewQuota = options.forceExtraBatch
    ? Math.max(15, options.dailyNewLimit)
    : options.category && options.category !== 'ALL'
    ? Math.max(15, options.dailyNewLimit)
    : Math.max(0, options.dailyNewLimit - options.todayNewCount);

  const newCards = pool
    .filter((w) => !progressMap[w.id] || progressMap[w.id].status === 'new')
    .slice(0, remainingNewQuota);

  // If user specifically filtered a category OR explicitly clicked "再来一轮" when due+new are empty,
  // pick the weakest / most recently forgotten words for extra reinforcement practice
  if (dueCards.length === 0 && newCards.length === 0 && (options.forceExtraBatch || (options.category && options.category !== 'ALL'))) {
    return pool
      .slice()
      .sort((a, b) => {
        const pa = progressMap[a.id];
        const pb = progressMap[b.id];
        const la = pa?.lapses ?? 0;
        const lb = pb?.lapses ?? 0;
        if (lb !== la) return lb - la;
        return (pa?.dueAt ?? 0) - (pb?.dueAt ?? 0);
      })
      .slice(0, 15);
  }

  return [...dueCards, ...newCards];
}

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
