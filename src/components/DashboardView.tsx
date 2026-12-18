import {
  AlertTriangle,
  BookOpen,
  Flame,
  GraduationCap,
  Layers,
  PenTool,
  Play,
  Shuffle,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { DailyLog, ProgressState, StudyMode, WordItem } from '../types/vocab';

interface DashboardViewProps {
  words: WordItem[];
  progressMap: Record<string, ProgressState>;
  dailyLogs: Record<string, DailyLog>;
  stats: {
    totalWords: number;
    mastered: number;
    learning: number;
    newCount: number;
    dueCount: number;
    stubbornCount: number;
    todayReviewed: number;
    todayForgot: number;
    todayNew: number;
    streak: number;
    categories: string[];
  };
  dailyNewLimit: number;
  onStartStudy: (category: string, mode?: StudyMode) => void;
}

export function DashboardView({
  words,
  progressMap,
  dailyLogs,
  stats,
  dailyNewLimit,
  onStartStudy,
}: DashboardViewProps) {
  const remainingNew = Math.max(0, Math.min(stats.newCount, dailyNewLimit - stats.todayNew));
  const todayTarget = stats.dueCount + remainingNew;
  const confusableCount = words.filter((w) => w.similarWords.length > 0).length;

  // Build last 14 days activity bars
  const last14Days = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - idx));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const log = dailyLogs[key];
    return {
      key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      count: log?.reviewedCount ?? 0,
    };
  });
  const maxDailyCount = Math.max(10, ...last14Days.map((d) => d.count));

  // Category breakdown
  const categoryStats = stats.categories.map((cat) => {
    const catWords = words.filter((w) => w.category === cat);
    const mastered = catWords.filter((w) => progressMap[w.id]?.status === 'mastered').length;
    const due = catWords.filter((w) => {
      const p = progressMap[w.id];
      return p && p.status !== 'new' && p.dueAt <= Date.now();
    }).length;
    return { name: cat, total: catWords.length, mastered, due };
  });

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Study Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-indigo-400/20 blur-2xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>FSRS 抗遗忘引擎已就绪</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {todayTarget > 0 ? `今日待攻克 ${todayTarget} 个单词` : '今日计划已全部清空！'}
            </h1>
            <p className="text-sm text-indigo-100">
              到期复习 <strong className="text-white">{stats.dueCount}</strong> 词 · 待激活旧词{' '}
              <strong className="text-white">{remainingNew}</strong> 词 · 今日已刷{' '}
              <strong className="text-white">{stats.todayReviewed}</strong> 次
            </p>
          </div>

          <button
            type="button"
            onClick={() => onStartStudy('ALL', 'flashcard')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-base font-bold text-brand-700 shadow-md transition hover:bg-indigo-50 active:scale-95"
          >
            <Play className="h-5 w-5 fill-brand-600" />
            <span>{todayTarget > 0 ? '开始今日复习' : '自由巩固练习'}</span>
          </button>
        </div>
      </section>

      {/* Quick Stats Grid */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">词库总量</span>
            <BookOpen className="h-4 w-4 text-brand-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.totalWords}</div>
          <div className="mt-1 text-xs text-slate-400">待激活 {stats.newCount} 词</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">已牢固掌握</span>
            <GraduationCap className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">{stats.mastered}</div>
          <div className="mt-1 text-xs text-slate-400">
            掌握率 {stats.totalWords ? Math.round((stats.mastered / stats.totalWords) * 100) : 0}%
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">记忆巩固中</span>
            <TrendingUp className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.learning}</div>
          <div className="mt-1 text-xs text-slate-400">顽固词 {stats.stubbornCount} 个</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">连续打卡</span>
            <Flame className="h-4 w-4 text-orange-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-orange-600">{stats.streak} 天</div>
          <div className="mt-1 text-xs text-slate-400">今日已复习 {stats.todayReviewed} 次</div>
        </div>
      </section>

      {/* Specialized Anti-Forgetting Training Modes */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-800">专项抗遗忘训练</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onStartStudy('STUBBORN', 'flashcard')}
            className="group flex items-start gap-3.5 rounded-2xl border border-rose-200/80 bg-rose-50/50 p-4 text-left transition hover:border-rose-300 hover:bg-rose-50"
          >
            <div className="rounded-xl bg-rose-100 p-2.5 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">顽固词急救包</span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                  {stats.stubbornCount} 词
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                自动收集遗忘 ≥2 次的顽固单词，集中高频强化
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartStudy('ALL', 'cloze')}
            className="group flex items-start gap-3.5 rounded-2xl border border-brand-200/80 bg-brand-50/50 p-4 text-left transition hover:border-brand-300 hover:bg-brand-50"
          >
            <div className="rounded-xl bg-brand-100 p-2.5 text-brand-600">
              <PenTool className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">例句挖空实战</span>
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700">
                  主动拼写
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                用你手稿里的地道例句挖空测验，告别“眼熟不会用”
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartStudy('ALL', 'confusable')}
            className="group flex items-start gap-3.5 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 text-left transition hover:border-amber-300 hover:bg-amber-50"
          >
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
              <Shuffle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">易混词辨析</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                  {confusableCount} 组
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                成对对比形近词与义近词，专治记混写错
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* 14-day Activity Chart */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">近 14 天复习曲线</h2>
          <span className="text-xs text-slate-400">每天 5 分钟，遗忘率直降 70%</span>
        </div>
        <div className="flex h-28 items-end gap-1.5 sm:gap-2">
          {last14Days.map((day) => {
            const pct = Math.max(8, Math.round((day.count / maxDailyCount) * 100));
            return (
              <div key={day.key} className="group flex flex-1 flex-col items-center gap-1.5">
                <div className="relative flex h-20 w-full items-end justify-center">
                  <div
                    style={{ height: `${day.count > 0 ? pct : 6}%` }}
                    title={`${day.label}: 复习 ${day.count} 次`}
                    className={`w-full max-w-[26px] rounded-t-md transition-all ${
                      day.count > 0
                        ? 'bg-brand-500 group-hover:bg-brand-600'
                        : 'bg-slate-100'
                    }`}
                  />
                </div>
                <span className="text-[10px] text-slate-400">{day.label.split('/')[1]}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Scene Categories */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-800">
            <Layers className="h-4 w-4 text-brand-500" />
            <span>按场景突击复习（{categoryStats.length} 个主题）</span>
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {categoryStats.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => onStartStudy(cat.name, 'flashcard')}
              className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 text-left transition hover:border-brand-300 hover:shadow-sm active:scale-[0.98]"
            >
              <div className="flex items-start justify-between gap-1">
                <span className="line-clamp-1 text-sm font-semibold text-slate-800">
                  {cat.name}
                </span>
                {cat.due > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                    待复 {cat.due}
                  </span>
                )}
              </div>
              <div className="mt-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{cat.total} 词</span>
                  <span>掌握 {cat.mastered}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${cat.total ? (cat.mastered / cat.total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
