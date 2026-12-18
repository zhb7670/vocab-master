import { Volume2 } from 'lucide-react';
import { useState } from 'react';
import type { Accent } from '../types/vocab';
import { speakEnglish } from '../utils/speech';

interface AudioButtonsProps {
  text: string;
  phoneticUs?: string;
  phoneticUk?: string;
  compact?: boolean;
  isSentence?: boolean;
  defaultAccent?: Accent;
}

export function AudioButtons({
  text,
  phoneticUs,
  phoneticUk,
  compact = false,
  isSentence = false,
  defaultAccent = 'us',
}: AudioButtonsProps) {
  const [playing, setPlaying] = useState<Accent | null>(null);

  const handlePlay = async (e: React.MouseEvent, accent: Accent) => {
    e.stopPropagation();
    setPlaying(accent);
    try {
      await speakEnglish(text, accent, isSentence);
    } finally {
      setPlaying(null);
    }
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={(e) => handlePlay(e, defaultAccent)}
          title={defaultAccent === 'us' ? '美式发音' : '英式发音'}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition ${
            playing === defaultAccent
              ? 'bg-brand-600 text-white'
              : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
          }`}
        >
          <Volume2 className={`h-3.5 w-3.5 ${playing === defaultAccent ? 'animate-pulse' : ''}`} />
          <span>{defaultAccent === 'us' ? '美' : '英'}</span>
        </button>
        <button
          type="button"
          onClick={(e) => handlePlay(e, defaultAccent === 'us' ? 'uk' : 'us')}
          title={defaultAccent === 'us' ? '英式发音' : '美式发音'}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition ${
            playing && playing !== defaultAccent
              ? 'bg-slate-800 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <span>{defaultAccent === 'us' ? '英' : '美'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={(e) => handlePlay(e, 'us')}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
          playing === 'us'
            ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
            : 'border-brand-200 bg-brand-50/70 text-brand-700 hover:bg-brand-100'
        }`}
      >
        <Volume2 className={`h-4 w-4 ${playing === 'us' ? 'animate-pulse' : ''}`} />
        <span className="font-semibold">美</span>
        {phoneticUs && <span className="font-mono text-xs opacity-90">{phoneticUs}</span>}
      </button>

      <button
        type="button"
        onClick={(e) => handlePlay(e, 'uk')}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
          playing === 'uk'
            ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
        }`}
      >
        <Volume2 className={`h-4 w-4 ${playing === 'uk' ? 'animate-pulse' : ''}`} />
        <span className="font-semibold">英</span>
        {(phoneticUk || phoneticUs) && (
          <span className="font-mono text-xs opacity-80">{phoneticUk || phoneticUs}</span>
        )}
      </button>
    </div>
  );
}
