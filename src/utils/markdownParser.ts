import type {
  ExampleSentence,
  ReadingLine,
  ReadingPassage,
  RelatedWord,
  SimilarWord,
  WordItem,
} from '../types/vocab';

export interface ParseResult {
  words: WordItem[];
  passages: ReadingPassage[];
}

function slugifyId(prefix: string, text: string): string {
  const clean = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${prefix}-${clean || Math.random().toString(36).slice(2, 8)}`;
}

function cleanLine(line: string): string {
  return line.replace(/^\u3000+/, '').trim();
}

function extractPhonetics(text: string): { us?: string; uk?: string } {
  // Format: 英 /dəˈrekʃnz/  美 /dəˈrekʃnz/
  const ukMatch = text.match(/英\s*(\/[^/]+\/)/);
  const usMatch = text.match(/美\s*(\/[^/]+\/)/);
  if (ukMatch || usMatch) {
    return {
      uk: ukMatch ? ukMatch[1].trim() : undefined,
      us: usMatch ? usMatch[1].trim() : undefined,
    };
  }
  const single = text.match(/(\/[^/]+\/)/);
  if (single) {
    return { us: single[1].trim(), uk: single[1].trim() };
  }
  return {};
}

function isEnglishLine(text: string): boolean {
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const cjk = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  return latin > 3 && latin > cjk;
}

function parsePassageSection(title: string, lines: string[]): ReadingPassage | null {
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  const pairs: ReadingLine[] = [];
  let i = 0;
  while (i < nonEmpty.length) {
    const cur = nonEmpty[i];
    const next = nonEmpty[i + 1];
    if (isEnglishLine(cur) && next && !isEnglishLine(next)) {
      pairs.push({ en: cur, zh: next });
      i += 2;
    } else if (isEnglishLine(cur)) {
      pairs.push({ en: cur, zh: '' });
      i += 1;
    } else {
      if (pairs.length > 0 && !pairs[pairs.length - 1].zh) {
        pairs[pairs.length - 1].zh = cur;
      }
      i += 1;
    }
  }
  if (pairs.length === 0) return null;
  return {
    id: slugifyId('passage', title),
    title,
    lines: pairs,
  };
}

/**
 * Parse Style 3 block: starts with `**word**` (no leading bullet)
 */
function parseStyle3Word(word: string, category: string, bodyLines: string[], now: number): WordItem {
  let phoneticUs: string | undefined;
  let phoneticUk: string | undefined;
  let partOfSpeech: string | undefined;
  const meanings: string[] = [];
  const examples: ExampleSentence[] = [];
  const relatedWords: RelatedWord[] = [];
  const collocations: string[] = [];
  const similarWords: SimilarWord[] = [];
  const tips: string[] = [];

  let mode: '' | 'meaning' | 'examples' | 'collocations' | 'similar' | 'tips' = '';

  for (const raw of bodyLines) {
    const line = cleanLine(raw);
    if (!line) continue;

    if (/^英\s*\//.test(line) || /^美\s*\//.test(line)) {
      const p = extractPhonetics(line);
      if (p.uk) phoneticUk = p.uk;
      if (p.us) phoneticUs = p.us;
      continue;
    }
    if (/^词性[:：]/.test(line)) {
      partOfSpeech = line.replace(/^词性[:：]\s*/, '').trim();
      mode = '';
      continue;
    }
    if (/^释义[:：]/.test(line)) {
      const rest = line.replace(/^释义[:：]\s*/, '').trim();
      if (rest) meanings.push(rest);
      mode = 'meaning';
      continue;
    }
    if (/^例句[:：]/.test(line)) {
      if (mode === 'similar' && similarWords.length > 0) {
        const cleaned = line.replace(/^例句[:：]\s*/, '').trim();
        const splitIdx = cleaned.search(/[\u4e00-\u9fa5]/);
        if (splitIdx > 0) {
          similarWords[similarWords.length - 1].example = {
            en: cleaned.slice(0, splitIdx).trim(),
            zh: cleaned.slice(splitIdx).trim(),
          };
        } else if (cleaned) {
          similarWords[similarWords.length - 1].example = { en: cleaned, zh: '' };
        }
        continue;
      }
      mode = 'examples';
      continue;
    }
    if (/^变形[:：]/.test(line)) {
      const rest = line.replace(/^变形[:：]\s*/, '').trim();
      if (rest) {
        const parts = rest.split(/[，,]\s*/).filter(Boolean);
        for (const p of parts) {
          const m = p.match(/^([A-Za-z][A-Za-z\s'-]*?)\s*[（(](.+)[）)]$/);
          if (m) {
            relatedWords.push({ word: m[1].trim(), info: m[2].trim() });
          } else {
            relatedWords.push({ word: p.trim() });
          }
        }
      }
      mode = '';
      continue;
    }
    if (/^常见搭配[:：]/.test(line)) {
      mode = 'collocations';
      continue;
    }
    if (/^(形近相关词|形近词|相似词)[:：]?/.test(line)) {
      mode = 'similar';
      continue;
    }
    if (/^提示[:：]/.test(line)) {
      const rest = line.replace(/^提示[:：]\s*/, '').trim();
      if (rest) tips.push(rest);
      mode = 'tips';
      continue;
    }

    if (mode === 'meaning') {
      meanings.push(line);
    } else if (mode === 'examples') {
      const cleaned = line.replace(/^\d+\.\s*/, '').trim();
      // Split English sentence and Chinese translation
      const splitIdx = cleaned.search(/[\u4e00-\u9fa5]/);
      if (splitIdx > 0) {
        const en = cleaned.slice(0, splitIdx).trim();
        const zh = cleaned.slice(splitIdx).trim();
        examples.push({ en, zh });
      } else if (cleaned) {
        examples.push({ en: cleaned, zh: '' });
      }
    } else if (mode === 'collocations') {
      const cleaned = line.replace(/^-\s*/, '').trim();
      if (cleaned) collocations.push(cleaned);
    } else if (mode === 'similar') {
      if (line.startsWith('-')) {
        const content = line.replace(/^-\s*/, '').trim();
        const mPhonetic = content.match(/^([A-Za-z][A-Za-z\s'-]*?)\s+(\/[^/]+\/)\s*(.*)$/);
        if (mPhonetic) {
          similarWords.push({
            type: 'confusable',
            word: mPhonetic[1].trim(),
            phonetic: mPhonetic[2].trim(),
            meaning: mPhonetic[3].trim(),
          });
        } else {
          const mPlain = content.match(/^([A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z'-]+)?)\s+(.*)$/);
          if (mPlain) {
            similarWords.push({
              type: 'confusable',
              word: mPlain[1].trim(),
              meaning: mPlain[2].trim(),
            });
          }
        }
      }
    } else if (mode === 'tips') {
      tips.push(line);
    }
  }

  return {
    id: slugifyId('w', word),
    word: word.trim(),
    category,
    phoneticUs,
    phoneticUk,
    partOfSpeech,
    meaning: meanings.join('；') || '待补充释义',
    examples,
    relatedWords,
    collocations,
    similarWords,
    tips,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Parse Style 1 & Style 2 block: starts with `- **Word**`
 */
function parseStyle12Word(word: string, category: string, bodyLines: string[], now: number): WordItem {
  let phoneticUs: string | undefined;
  let phoneticUk: string | undefined;
  let meaning = '';
  const examples: ExampleSentence[] = [];
  const relatedWords: RelatedWord[] = [];
  const collocations: string[] = [];
  const similarWords: SimilarWord[] = [];
  const tips: string[] = [];

  type Section = 'root' | 'related' | 'similar-syn' | 'similar-conf' | 'tips';
  let section: Section = 'root';
  let pendingEnExample = '';
  let currentRelated: RelatedWord | null = null;
  let pendingRelEn = '';

  const flushRelatedExample = () => {
    if (currentRelated && pendingRelEn) {
      currentRelated.examples = currentRelated.examples || [];
      currentRelated.examples.push({ en: pendingRelEn, zh: '' });
      pendingRelEn = '';
    }
  };

  for (const raw of bodyLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Strip leading bullet `- ` or `-`
    const noBullet = trimmed.replace(/^-\s*/, '').trim();
    if (!noBullet) continue;

    // Section switches
    if (/^(变形\/相关词|原形\/变形|原级\/比较级|变形\/时态变化|相关词|变形)[:：]?$/.test(noBullet)) {
      flushRelatedExample();
      currentRelated = null;
      section = 'related';
      continue;
    }
    if (/^相似词/.test(noBullet)) {
      flushRelatedExample();
      currentRelated = null;
      section = 'similar-syn';
      continue;
    }
    if (/义近单词|近义词/.test(noBullet)) {
      section = 'similar-syn';
      continue;
    }
    if (/形近单词|形近词|易混词/.test(noBullet)) {
      section = 'similar-conf';
      continue;
    }
    if (/^(语法要点&记忆|语法要点|记忆提示|语法&记忆|用法提示)[:：]/.test(noBullet)) {
      flushRelatedExample();
      currentRelated = null;
      section = 'tips';
      const rest = noBullet.replace(/^(语法要点&记忆|语法要点|记忆提示|语法&记忆|用法提示)[:：]\s*/, '').trim();
      if (rest) tips.push(rest);
      continue;
    }

    if (section === 'root') {
      if (/^音标[:：]/.test(noBullet)) {
        const p = extractPhonetics(noBullet.replace(/^音标[:：]\s*/, ''));
        if (p.us) phoneticUs = p.us;
        if (p.uk) phoneticUk = p.uk;
      } else if (/^中文[:：]/.test(noBullet)) {
        meaning = noBullet.replace(/^中文[:：]\s*/, '').trim();
      } else if (/^英文例句[:：]/.test(noBullet)) {
        if (pendingEnExample) {
          examples.push({ en: pendingEnExample, zh: '' });
        }
        pendingEnExample = noBullet.replace(/^英文例句[:：]\s*/, '').trim();
      } else if (/^中文例句[:：]/.test(noBullet)) {
        const zh = noBullet.replace(/^中文例句[:：]\s*/, '').trim();
        if (pendingEnExample) {
          examples.push({ en: pendingEnExample, zh });
          pendingEnExample = '';
        } else if (examples.length > 0 && !examples[examples.length - 1].zh) {
          examples[examples.length - 1].zh = zh;
        }
      } else if (/^(常见搭配|常用搭配|搭配)[:：]/.test(noBullet)) {
        const rest = noBullet.replace(/^(常见搭配|常用搭配|搭配)[:：]\s*/, '').trim();
        if (rest) collocations.push(...rest.split(/[；;]/).map((s) => s.trim()).filter(Boolean));
      }
    } else if (section === 'related') {
      if (/^音标[:：]/.test(noBullet) && currentRelated) {
        currentRelated.phonetic = noBullet.replace(/^音标[:：]\s*/, '').trim();
      } else if (/^英文例句[:：]/.test(noBullet) && currentRelated) {
        flushRelatedExample();
        pendingRelEn = noBullet.replace(/^英文例句[:：]\s*/, '').trim();
      } else if (/^中文例句[:：]/.test(noBullet) && currentRelated) {
        const zh = noBullet.replace(/^中文例句[:：]\s*/, '').trim();
        currentRelated.examples = currentRelated.examples || [];
        if (pendingRelEn) {
          currentRelated.examples.push({ en: pendingRelEn, zh });
          pendingRelEn = '';
        }
      } else if (/^[A-Za-z]/.test(noBullet)) {
        flushRelatedExample();
        const phoneticMatch = noBullet.match(/(\/[^/]+\/)/);
        const phonetic = phoneticMatch ? phoneticMatch[1] : undefined;
        const withoutPhonetic = noBullet.replace(/\/[^/]+\//, '').trim();
        const m = withoutPhonetic.match(/^([A-Za-z][A-Za-z\s'-]*?)\s*([（(].*|[：:].*)$/);
        if (m) {
          currentRelated = {
            word: m[1].trim(),
            info: m[2].replace(/^[：:]\s*/, '').trim(),
            phonetic,
          };
        } else {
          currentRelated = { word: withoutPhonetic, phonetic };
        }
        relatedWords.push(currentRelated);
      }
    } else if (section === 'similar-syn' || section === 'similar-conf') {
      if (/^[A-Za-z]/.test(noBullet) && !/无此单词/.test(noBullet)) {
        const phoneticMatch = noBullet.match(/(\/[^/]+\/)/);
        const phonetic = phoneticMatch ? phoneticMatch[1] : undefined;
        const rest = noBullet.replace(/\/[^/]+\//, '').trim();
        const firstSpace = rest.search(/\s+/);
        const simWord = firstSpace > 0 ? rest.slice(0, firstSpace).trim() : rest;
        const simMeaning = firstSpace > 0 ? rest.slice(firstSpace).trim() : '';
        if (simWord) {
          similarWords.push({
            type: section === 'similar-syn' ? 'synonym' : 'confusable',
            word: simWord,
            phonetic,
            meaning: simMeaning,
          });
        }
      }
    } else if (section === 'tips') {
      if (/^(常见搭配|常用搭配|搭配)[:：]/.test(noBullet)) {
        const rest = noBullet.replace(/^(常见搭配|常用搭配|搭配)[:：]\s*/, '').trim();
        if (rest) collocations.push(...rest.split(/[；;]/).map((s) => s.trim()).filter(Boolean));
      } else {
        tips.push(noBullet);
      }
    }
  }

  if (pendingEnExample) {
    examples.push({ en: pendingEnExample, zh: '' });
  }
  flushRelatedExample();

  return {
    id: slugifyId('w', word),
    word: word.trim(),
    category,
    phoneticUs,
    phoneticUk,
    meaning: meaning || '待补充释义',
    examples,
    relatedWords,
    collocations,
    similarWords,
    tips,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Main Markdown parser supporting all 3 styles from the user's vocabulary notes + bilingual passages.
 */
export function parseVocabMarkdown(markdown: string, defaultCategory = '未分类'): ParseResult {
  const lines = markdown.split(/\r?\n/);
  const now = Date.now();
  const wordMap = new Map<string, WordItem>();
  const passages: ReadingPassage[] = [];

  // Split by `## ` headings
  const sections: { title: string; lines: string[] }[] = [];
  let currentSection = { title: defaultCategory, lines: [] as string[] };

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      if (currentSection.lines.length > 0) {
        sections.push(currentSection);
      }
      currentSection = { title: h2[1].trim(), lines: [] };
    } else {
      currentSection.lines.push(line);
    }
  }
  if (currentSection.lines.length > 0) {
    sections.push(currentSection);
  }

  for (const sec of sections) {
    const isPassageTitle = /短文/.test(sec.title);
    // Check if this section actually contains word cards
    const hasWordCards = sec.lines.some(
      (l) => /^-\s+\*\*[A-Za-z]/.test(l.trim()) || /^\*\*[A-Za-z][^*]+\*\*\s*$/.test(l.trim())
    );

    if (isPassageTitle && !hasWordCards) {
      const passage = parsePassageSection(sec.title, sec.lines);
      if (passage) passages.push(passage);
      continue;
    }

    // If a passage section also has word cards below it, extract the leading passage text too
    if (isPassageTitle && hasWordCards) {
      const firstWordIdx = sec.lines.findIndex(
        (l) => /^-\s+\*\*[A-Za-z]/.test(l.trim()) || /^\*\*[A-Za-z][^*]+\*\*\s*$/.test(l.trim())
      );
      if (firstWordIdx > 2) {
        const passage = parsePassageSection(sec.title, sec.lines.slice(0, firstWordIdx));
        if (passage && passage.lines.length >= 2) {
          passages.push(passage);
        }
      }
    }

    // Parse word entries within the section
    type EntryDraft = { word: string; style: '12' | '3'; lines: string[] };
    const entries: EntryDraft[] = [];
    let currentEntry: EntryDraft | null = null;

    for (let i = 0; i < sec.lines.length; i++) {
      const line = sec.lines[i];
      const trimmed = line.trim();

      // Style 1/2 header: `- **Word**`
      const m12 = line.match(/^\s*-\s+\*\*([A-Za-z][^*]+)\*\*\s*$/);
      if (m12) {
        if (currentEntry) entries.push(currentEntry);
        currentEntry = { word: m12[1].trim(), style: '12', lines: [] };
        continue;
      }

      // Edge case in Style 2: `- reunion` (forgot bold) followed directly by `- 音标:` or `- 中文:`
      const mUnbold = line.match(/^\s*-\s+([A-Za-z][A-Za-z\s'-]{1,35})\s*$/);
      if (mUnbold && i + 1 < sec.lines.length && /^\s*-\s*(音标|中文)[:：]/.test(sec.lines[i + 1])) {
        if (currentEntry) entries.push(currentEntry);
        currentEntry = { word: mUnbold[1].trim(), style: '12', lines: [] };
        continue;
      }

      // Style 3 header: `**word**` at start of line
      const m3 = trimmed.match(/^\*\*([A-Za-z][^*]+)\*\*$/);
      if (m3 && !line.trimStart().startsWith('-')) {
        if (currentEntry) entries.push(currentEntry);
        currentEntry = { word: m3[1].trim(), style: '3', lines: [] };
        continue;
      }

      if (currentEntry) {
        currentEntry.lines.push(line);
      }
    }
    if (currentEntry) entries.push(currentEntry);

    for (const draft of entries) {
      const item =
        draft.style === '3'
          ? parseStyle3Word(draft.word, sec.title, draft.lines, now)
          : parseStyle12Word(draft.word, sec.title, draft.lines, now);

      const key = item.word.toLowerCase();
      // Deduplicate by word (keep the richer entry if duplicate exists)
      const existing = wordMap.get(key);
      if (!existing || item.examples.length + item.tips.length > existing.examples.length + existing.tips.length) {
        wordMap.set(key, item);
      }
    }
  }

  return {
    words: Array.from(wordMap.values()),
    passages,
  };
}
