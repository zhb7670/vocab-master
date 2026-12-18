import type { Accent } from '../types/vocab';

let currentAudio: HTMLAudioElement | null = null;

function stopCurrentAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithWebSpeech(text: string, accent: Accent, rate = 0.95): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
    utter.lang = targetLang;
    utter.rate = rate;

    const voices = synth.getVoices();
    // Prefer natural / Google / Microsoft voices matching the target accent
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase() && /natural|google|samantha|daniel|aria|libby/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));

    if (preferred) {
      utter.voice = preferred;
    }

    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    synth.speak(utter);
  });
}

/**
 * Plays English pronunciation supporting both US (美式) and UK (英式) accents.
 * Uses dictionary human-like TTS audio first (type=1 UK, type=2 US) for crisp pronunciation,
 * and seamlessly falls back to browser Web Speech API when offline or blocked.
 */
export async function speakEnglish(text: string, accent: Accent = 'us', isSentence = false): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) return;

  stopCurrentAudio();

  // For long sentences (> 140 chars), Web Speech API is smoother and avoids URL length limits
  if (isSentence && cleaned.length > 140) {
    await speakWithWebSpeech(cleaned, accent, 0.92);
    return;
  }

  const type = accent === 'uk' ? 1 : 2;
  const url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleaned)}&type=${type}`;

  return new Promise((resolve) => {
    try {
      const audio = new Audio(url);
      currentAudio = audio;
      let settled = false;

      const fallback = () => {
        if (settled) return;
        settled = true;
        currentAudio = null;
        speakWithWebSpeech(cleaned, accent, isSentence ? 0.92 : 0.95).then(resolve);
      };

      const timeoutId = window.setTimeout(() => {
        if (!settled && audio.readyState < 2) {
          audio.pause();
          fallback();
        }
      }, 2800);

      audio.onended = () => {
        window.clearTimeout(timeoutId);
        if (!settled) {
          settled = true;
          currentAudio = null;
          resolve();
        }
      };

      audio.onerror = () => {
        window.clearTimeout(timeoutId);
        fallback();
      };

      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {
          window.clearTimeout(timeoutId);
          fallback();
        });
      }
    } catch {
      speakWithWebSpeech(cleaned, accent, isSentence ? 0.92 : 0.95).then(resolve);
    }
  });
}

export function stopSpeaking() {
  stopCurrentAudio();
}
