import fs from 'node:fs';
import path from 'node:path';
import { parseVocabMarkdown } from '../src/utils/markdownParser.ts';

const sourcePath = 'd:/WeChat/xwechat_files/zhb7670_1004/msg/file/2026-12/记忆单词手稿.md';
const outPath = path.resolve('src/data/seedData.json');

const md = fs.readFileSync(sourcePath, 'utf8');
const result = parseVocabMarkdown(md);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');

const categories = new Map<string, number>();
let withExamples = 0;
let withPhonetics = 0;
let withSimilar = 0;
let withTips = 0;
let missingMeaning = 0;

for (const w of result.words) {
  categories.set(w.category, (categories.get(w.category) || 0) + 1);
  if (w.examples.length > 0) withExamples++;
  if (w.phoneticUs || w.phoneticUk) withPhonetics++;
  if (w.similarWords.length > 0) withSimilar++;
  if (w.tips.length > 0) withTips++;
  if (!w.meaning || w.meaning === '待补充释义') missingMeaning++;
}

console.log(`Parsed ${result.words.length} unique words across ${categories.size} categories.`);
console.log(`Parsed ${result.passages.length} bilingual reading passages.`);
console.log(`With examples: ${withExamples}, phonetics: ${withPhonetics}, similarWords: ${withSimilar}, tips: ${withTips}, missingMeaning: ${missingMeaning}`);
console.log('Passages:', result.passages.map((p) => `${p.title} (${p.lines.length} lines)`));
console.log('Sample word 1:', JSON.stringify(result.words[0], null, 2));
console.log('Sample last word:', JSON.stringify(result.words[result.words.length - 1], null, 2));
