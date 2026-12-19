export type Accent = 'us' | 'uk';

export type ReviewRating = 1 | 2 | 3 | 4; // 1=忘了(Again), 2=模糊(Hard), 3=记得(Good), 4=秒懂(Easy)

export interface ExampleSentence {
  en: string;
  zh: string;
}

export interface RelatedWord {
  word: string;
  info?: string; // e.g., "(n.) 守门员" or "(v. 过去式)：扔了"
  phonetic?: string;
  examples?: ExampleSentence[];
}

export interface SimilarWord {
  type: 'synonym' | 'confusable'; // 义近 vs 形近/易混
  word: string;
  phonetic?: string;
  meaning: string;
  example?: ExampleSentence;
}

export interface WordItem {
  id: string;
  word: string;
  category: string;
  phoneticUs?: string;
  phoneticUk?: string;
  partOfSpeech?: string;
  meaning: string;
  examples: ExampleSentence[];
  relatedWords: RelatedWord[];
  collocations: string[];
  similarWords: SimilarWord[];
  tips: string[]; // 语法要点 & 避坑记忆提示
  createdAt: number;
  updatedAt: number;
}

export interface ReadingLine {
  en: string;
  zh: string;
}

export interface ReadingPassage {
  id: string;
  title: string;
  lines: ReadingLine[];
}

export interface ProgressState {
  wordId: string;
  // SM-2 / FSRS-inspired adaptive spaced repetition state
  reps: number;           // 连续记住次数
  lapses: number;         // 遗忘总次数（>=2 进入顽固词急救包）
  easeFactor: number;     // 难度系数 (默认 2.5，最低 1.3)
  intervalDays: number;   // 当前间隔（天）
  dueAt: number;          // 下次到期时间戳 (ms)
  lastReviewedAt: number; // 上次复习时间戳 (ms)
  status: 'new' | 'learning' | 'review' | 'mastered';
  updatedAt: number;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  reviewedCount: number;
  forgotCount: number;
  newCount: number;
}

export interface UserSettings {
  defaultAccent: Accent;
  autoPlayAudio: boolean;
  dailyNewLimit: number;
  dailyReviewLimit: number;
  showPhoneticOnFront: boolean;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  syncCode: string; // 个人专属同步口令（用于隔离不同设备/用户的数据，无需复杂注册）
}

export interface GistConfig {
  token: string;
  gistId?: string;
}

export type StudyMode = 'flashcard' | 'cloze' | 'confusable';

export type ActiveTab = 'dashboard' | 'study' | 'library' | 'reading' | 'settings';
