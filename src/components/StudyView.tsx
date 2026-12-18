import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Lightbulb,
  PlusCircle,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ProgressState,
  RelatedWord,
  ReviewRating,
  StudyMode,
  UserSettings,
  WordItem,
} from '../types/vocab';
import { speakEnglish } from '../utils/speech';
import { buildStudyQueue, isStubbornWord, previewIntervalLabel } from '../utils/srs';
import { AudioButtons } from './AudioButtons';

interface StudyViewProps {
  words: WordItem[];
  progressMap: Record<string, ProgressState>;
  settings: UserSettings;
  todayNewCount: number;
  initialCategory: string;
  initialMode: StudyMode;
  onRate: (wordId: string, rating: ReviewRating) => void;
  onPromoteRelated: (rel: RelatedWord, category: string) => boolean;
  onBack: () => void;
}

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildClozeText(sentence: string, targetWord: string): { masked: string; answer: string } {
  const cleanTarget = targetWord.trim();
  // Match exact word or simple inflection prefix
  const regex = new RegExp(`\\b(${escapeRegExp(cleanTarget)}[a-z']*)\\b`, 'i');
  const match = sentence.match(regex);
  if (match) {
    return {
      masked: sentence.replace(regex, ' ______ '),
      answer: match[1],
    };
  }
  return { masked: sentence, answer: cleanTarget };
}

export function StudyView({
  words,
  progressMap,
  settings,
  todayNewCount,
  initialCategory,
  initialMode,
  onRate,
  onPromoteRelated,
  onBack,
}: StudyViewProps) {
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [category, setCategory] = useState<string>(initialCategory);
  const [sessionId, setSessionId] = useState(0);
  const [extraBatch, setExtraBatch] = useState(false);

  // Build queue once per session/filter change so cards don't jump around while rating
  const [queue, setQueue] = useState<WordItem[]>(() =>
    buildStudyQueue(words, progressMap, {
      category: initialCategory,
      dailyNewLimit: settings.dailyNewLimit,
      dailyReviewLimit: settings.dailyReviewLimit,
      todayNewCount,
      onlyConfusable: initialMode === 'confusable',
    })
  );

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [clozeInput, setClozeInput] = useState('');
  const [clozeChecked, setClozeChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [promotedToast, setPromotedToast] = useState<string>('');
  const [sessionStats, setSessionStats] = useState({ done: 0, forgot: 0 });

  // Rebuild queue when user switches mode, category, or clicks "再来一轮"
  useEffect(() => {
    const nextQueue = buildStudyQueue(words, progressMap, {
      category,
      dailyNewLimit: settings.dailyNewLimit,
      dailyReviewLimit: settings.dailyReviewLimit,
      todayNewCount,
      onlyConfusable: mode === 'confusable',
      forceExtraBatch: extraBatch,
    });
    setQueue(nextQueue);
    setIndex(0);
    setRevealed(false);
    setClozeInput('');
    setClozeChecked('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, category, sessionId, extraBatch]);

  const currentWord = queue[index];
  const currentProgress = currentWord ? progressMap[currentWord.id] : undefined;
  const stubborn = isStubbornWord(currentProgress);

  const clozeData = useMemo(() => {
    if (!currentWord || currentWord.examples.length === 0) return null;
    const ex = currentWord.examples[0];
    return {
      ...buildClozeText(ex.en, currentWord.word),
      zh: ex.zh,
      fullEn: ex.en,
    };
  }, [currentWord]);

  // Auto-play pronunciation on new card
  useEffect(() => {
    if (!currentWord || !settings.autoPlayAudio) return;
    const timer = window.setTimeout(() => {
      speakEnglish(currentWord.word, settings.defaultAccent, false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [currentWord?.id, settings.autoPlayAudio, settings.defaultAccent]);

  const handleRate = (rating: ReviewRating) => {
    if (!currentWord) return;
    onRate(currentWord.id, rating);
    setSessionStats((s) => ({
      done: s.done + 1,
      forgot: s.forgot + (rating === 1 ? 1 : 0),
    }));

    // If user forgot, re-insert this card 3 positions later in current session so they reinforce it right away!
    if (rating === 1 && index < queue.length - 1) {
      setQueue((prev) => {
        const copy = [...prev];
        const insertAt = Math.min(copy.length, index + 4);
        copy.splice(insertAt, 0, currentWord);
        return copy;
      });
    }

    setIndex((i) => i + 1);
    setRevealed(false);
    setClozeInput('');
    setClozeChecked('idle');
  };

  // Keyboard shortcuts for desktop speed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!currentWord) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!revealed) setRevealed(true);
      } else if (e.key.toLowerCase() === 'r') {
        speakEnglish(currentWord.word, settings.defaultAccent, false);
      } else if (revealed) {
        if (e.key === '1') handleRate(1);
        else if (e.key === '2') handleRate(2);
        else if (e.key === '3') handleRate(3);
        else if (e.key === '4') handleRate(4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWord, revealed, settings.defaultAccent, index, queue.length]);

  const checkCloze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clozeData) return;
    const userVal = clozeInput.trim().toLowerCase();
    const expected = clozeData.answer.trim().toLowerCase();
    const baseWord = currentWord.word.trim().toLowerCase();
    const ok = userVal === expected || userVal === baseWord;
    setClozeChecked(ok ? 'correct' : 'wrong');
    setRevealed(true);
    speakEnglish(clozeData.fullEn, settings.defaultAccent, true);
  };

  const handlePromote = (rel: RelatedWord) => {
    if (!currentWord) return;
    const added = onPromoteRelated(rel, currentWord.category);
    setPromotedToast(added ? `已将「${rel.word}」加入独立复习词库` : `「${rel.word}」已在词库中`);
    window.setTimeout(() => setPromotedToast(''), 2400);
  };

  const categories = useMemo(
    () => Array.from(new Set(words.map((w) => w.category))),
    [words]
  );

  const progressPct = queue.length > 0 ? Math.min(100, Math.round((index / queue.length) * 100)) : 100;

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-200/70"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回首页</span>
        </button>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-xs font-semibold">
          {(
            [
              ['flashcard', '闪卡'],
              ['cloze', '例句挖空'],
              ['confusable', '易混辨析'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === m ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Category Filter */}
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="max-w-[140px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-brand-400"
        >
          <option value="ALL">全部到期/新词</option>
          <option value="STUBBORN">顽固词急救包</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            进度 {Math.min(index, queue.length)} / {queue.length}
          </span>
          <span className="hidden sm:inline text-slate-400">
            快捷键：空格翻面 · 1-4评分 · R重听
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full rounded-full bg-brand-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Promoted Toast */}
      {promotedToast && (
        <div className="rounded-xl bg-emerald-600 px-4 py-2 text-center text-xs font-medium text-white shadow">
          {promotedToast}
        </div>
      )}

      {/* Finished / Empty State */}
      {!currentWord ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-slate-900">
            {sessionStats.done > 0 ? '太棒了！本轮复习已完成' : '当前队列暂无待复习单词'}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {sessionStats.done > 0
              ? `本轮共完成 ${sessionStats.done} 次提取记忆，其中重新强化了 ${sessionStats.forgot} 次遗忘词。`
              : category === 'STUBBORN'
              ? '目前还没有顽固词，继续保持！'
              : '你可以切换其他场景或模式继续巩固。'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              回到仪表盘
            </button>
            <button
              type="button"
              onClick={() => {
                setExtraBatch(true);
                setSessionId((n) => n + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <RotateCcw className="h-4 w-4" />
              <span>再来一轮（加练 15 词）</span>
            </button>
          </div>
        </div>
      ) : (
        /* Active Study Card */
        <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-card">
          {/* Card Header Badges */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              {currentWord.category}
            </span>
            <div className="flex items-center gap-2">
              {stubborn && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                  <AlertTriangle className="h-3 w-3" />
                  <span>遗忘 {currentProgress?.lapses} 次</span>
                </span>
              )}
              {currentProgress && currentProgress.reps > 0 && (
                <span className="text-xs text-slate-400">已连续记住 {currentProgress.reps} 次</span>
              )}
            </div>
          </div>

          {/* Card Front Area */}
          <div className="px-5 py-7 text-center sm:px-8">
            {mode === 'cloze' && clozeData ? (
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>根据语境填入正确单词</span>
                </span>
                <p className="text-lg font-medium leading-relaxed text-slate-900 sm:text-xl">
                  {revealed ? clozeData.fullEn : clozeData.masked}
                </p>
                {clozeData.zh && <p className="text-sm text-slate-500">{clozeData.zh}</p>}

                <div className="flex justify-center">
                  <AudioButtons
                    text={currentWord.word}
                    phoneticUs={settings.showPhoneticOnFront ? currentWord.phoneticUs : undefined}
                    phoneticUk={settings.showPhoneticOnFront ? currentWord.phoneticUk : undefined}
                  />
                </div>

                {!revealed ? (
                  <form onSubmit={checkCloze} className="mx-auto flex max-w-sm gap-2 pt-2">
                    <input
                      type="text"
                      value={clozeInput}
                      onChange={(e) => setClozeInput(e.target.value)}
                      placeholder="输入英文单词..."
                      autoFocus
                      className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-center text-base font-semibold text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
                    >
                      核对
                    </button>
                  </form>
                ) : (
                  <div
                    className={`mx-auto max-w-sm rounded-xl px-4 py-2 text-sm font-semibold ${
                      clozeChecked === 'correct'
                        ? 'bg-emerald-50 text-emerald-700'
                        : clozeChecked === 'wrong'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {clozeChecked === 'correct'
                      ? `拼写完全正确：${clozeData.answer}`
                      : `正确答案：${clozeData.answer}（主词：${currentWord.word}）`}
                  </div>
                )}
              </div>
            ) : (
              /* Flashcard & Confusable Front */
              <div className="space-y-4">
                <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  {currentWord.word}
                </h2>
                {currentWord.partOfSpeech && (
                  <p className="text-xs font-medium text-slate-400">{currentWord.partOfSpeech}</p>
                )}
                <AudioButtons
                  text={currentWord.word}
                  phoneticUs={settings.showPhoneticOnFront ? currentWord.phoneticUs : undefined}
                  phoneticUk={settings.showPhoneticOnFront ? currentWord.phoneticUk : undefined}
                />

                {/* Confusable Challenge Hint on Front */}
                {mode === 'confusable' && currentWord.similarWords.length > 0 && (
                  <div className="mx-auto mt-4 max-w-md rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-left">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-800">
                      <Shuffle className="h-3.5 w-3.5" />
                      <span>想一想：它和下面这些词有什么区别？</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {currentWord.similarWords.map((sw, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => speakEnglish(sw.word, settings.defaultAccent)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:text-brand-600"
                        >
                          <Volume2 className="h-3 w-3 text-amber-600" />
                          <span>{sw.word}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!revealed && (
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>显示释义与笔记</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card Back Details (Revealed) */}
          {revealed && (
            <div className="space-y-5 border-t border-slate-100 bg-slate-50/40 px-5 py-6 text-left sm:px-8">
              {/* Core Meaning */}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  核心释义
                </div>
                <p className="mt-1.5 text-base font-semibold leading-relaxed text-slate-900">
                  {currentWord.meaning}
                </p>
              </div>

              {/* Examples with US/UK Audio */}
              {currentWord.examples.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    地道例句（点击可跟读）
                  </div>
                  {currentWord.examples.map((ex, i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-relaxed text-slate-800">
                          {ex.en}
                        </p>
                        <AudioButtons
                          text={ex.en}
                          compact
                          isSentence
                          defaultAccent={settings.defaultAccent}
                        />
                      </div>
                      {ex.zh && <p className="mt-1 text-xs text-slate-500">{ex.zh}</p>}
                    </div>
                  ))}
                </div>
              )}

              {/* Tips & Grammar Pitfalls */}
              {currentWord.tips.length > 0 && (
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                    <Lightbulb className="h-4 w-4 text-amber-600" />
                    <span>你的独家记忆与避坑提示</span>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-950">
                    {currentWord.tips.map((t, i) => (
                      <li key={i}>• {t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Collocations */}
              {currentWord.collocations.length > 0 && (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    常见搭配
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {currentWord.collocations.map((col, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                      >
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Similar / Confusable Words */}
              {currentWord.similarWords.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    形近 / 义近辨析
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {currentWord.similarWords.map((sw, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                sw.type === 'synonym'
                                  ? 'bg-sky-100 text-sky-700'
                                  : 'bg-purple-100 text-purple-700'
                              }`}
                            >
                              {sw.type === 'synonym' ? '义近' : '形近'}
                            </span>
                            <strong className="text-sm text-slate-900">{sw.word}</strong>
                          </div>
                          <AudioButtons
                            text={sw.word}
                            compact
                            defaultAccent={settings.defaultAccent}
                          />
                        </div>
                        {sw.phonetic && (
                          <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                            {sw.phonetic}
                          </div>
                        )}
                        <p className="mt-1 text-slate-600">{sw.meaning}</p>
                        {sw.example && (
                          <p className="mt-1 border-t border-slate-100 pt-1 text-[11px] text-slate-500">
                            {sw.example.en} {sw.example.zh}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Related / Inflected Words */}
              {currentWord.relatedWords.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    变形 / 相关词
                  </div>
                  <div className="space-y-2">
                    {currentWord.relatedWords.map((rel, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-slate-900">{rel.word}</span>
                          {rel.phonetic && (
                            <span className="ml-1.5 font-mono text-slate-400">{rel.phonetic}</span>
                          )}
                          {rel.info && <span className="ml-2 text-slate-600">{rel.info}</span>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <AudioButtons
                            text={rel.word}
                            compact
                            defaultAccent={settings.defaultAccent}
                          />
                          <button
                            type="button"
                            onClick={() => handlePromote(rel)}
                            title="拆分为独立单词加入复习计划"
                            className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <PlusCircle className="h-3 w-3" />
                            <span>独立背</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rating Action Bar */}
              <div className="sticky bottom-0 -mx-5 -mb-6 border-t border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur sm:-mx-8 sm:px-8">
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      [1, '忘了', 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'],
                      [2, '模糊', 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'],
                      [3, '记得', 'bg-brand-50 text-brand-700 border-brand-200 hover:bg-brand-100'],
                      [4, '秒懂', 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'],
                    ] as const
                  ).map(([rating, label, style]) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => handleRate(rating)}
                      className={`flex flex-col items-center rounded-2xl border py-2.5 transition active:scale-95 ${style}`}
                    >
                      <span className="text-sm font-bold">{label}</span>
                      <span className="mt-0.5 text-[11px] opacity-80">
                        {previewIntervalLabel(currentProgress, currentWord.id, rating)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
