import { BookOpenText, Eye, EyeOff, Volume2 } from 'lucide-react';
import { useState } from 'react';
import type { Accent, ReadingPassage } from '../types/vocab';
import { speakEnglish } from '../utils/speech';

interface ReadingViewProps {
  passages: ReadingPassage[];
  defaultAccent: Accent;
}

export function ReadingView({ passages, defaultAccent }: ReadingViewProps) {
  const [selectedId, setSelectedId] = useState(passages[0]?.id || '');
  const [showChinese, setShowChinese] = useState(true);
  const [accent, setAccent] = useState<Accent>(defaultAccent);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);

  const activePassage = passages.find((p) => p.id === selectedId) || passages[0];

  const handlePlayLine = async (idx: number, text: string) => {
    setPlayingIdx(idx);
    try {
      await speakEnglish(text, accent, true);
    } finally {
      setPlayingIdx(null);
    }
  };

  if (!activePassage) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        暂无双语短文
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Passage Selector Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
        {passages.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              p.id === activePassage.id
                ? 'bg-brand-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {p.title}
          </button>
        ))}
      </div>

      {/* Reader Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-5 w-5 text-brand-600" />
            <h2 className="text-lg font-bold text-slate-900">{activePassage.title}</h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Accent switch */}
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAccent('us')}
                className={`rounded-lg px-2.5 py-1 ${
                  accent === 'us' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
                }`}
              >
                美式朗读
              </button>
              <button
                type="button"
                onClick={() => setAccent('uk')}
                className={`rounded-lg px-2.5 py-1 ${
                  accent === 'uk' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
                }`}
              >
                英式朗读
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowChinese((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {showChinese ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showChinese ? '隐藏译文' : '显示译文'}</span>
            </button>
          </div>
        </div>

        <p className="mb-4 text-xs text-slate-400">
          点击任意英文句子即可跟读发音，可先隐藏中文翻译检验听力与阅读理解。
        </p>

        <div className="space-y-3">
          {activePassage.lines.map((line, idx) => (
            <div
              key={idx}
              onClick={() => handlePlayLine(idx, line.en)}
              className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                playingIdx === idx
                  ? 'border-brand-400 bg-brand-50/70'
                  : 'border-slate-100 bg-slate-50/50 hover:border-brand-200 hover:bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium leading-relaxed text-slate-900 sm:text-base">
                  {line.en}
                </p>
                <Volume2
                  className={`mt-1 h-4 w-4 shrink-0 ${
                    playingIdx === idx ? 'animate-pulse text-brand-600' : 'text-slate-400'
                  }`}
                />
              </div>
              {showChinese && line.zh && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
                  {line.zh}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
