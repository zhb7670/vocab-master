import {
  Edit3,
  FileText,
  FileUp,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { Accent, ProgressState, WordItem } from '../types/vocab';
import { isStubbornWord } from '../utils/srs';
import { AudioButtons } from './AudioButtons';

interface LibraryViewProps {
  words: WordItem[];
  progressMap: Record<string, ProgressState>;
  defaultAccent: Accent;
  onUpsertWord: (
    item: Omit<WordItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => void;
  onDeleteWord: (wordId: string) => void;
  onImportMarkdown: (
    mdText: string,
    defaultCategory: string
  ) => { added: number; updated: number; addedPassages: number };
}

export function LibraryView({
  words,
  progressMap,
  defaultAccent,
  onUpsertWord,
  onDeleteWord,
  onImportMarkdown,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'new' | 'learning' | 'mastered' | 'stubborn'>('ALL');

  const [editingWord, setEditingWord] = useState<WordItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Add/Edit form states
  const [formWord, setFormWord] = useState('');
  const [formCategory, setFormCategory] = useState('日常');
  const [formPhoneticUs, setFormPhoneticUs] = useState('');
  const [formPhoneticUk, setFormPhoneticUk] = useState('');
  const [formMeaning, setFormMeaning] = useState('');
  const [formExEn, setFormExEn] = useState('');
  const [formExZh, setFormExZh] = useState('');
  const [formTips, setFormTips] = useState('');

  // Markdown import state
  const [mdInput, setMdInput] = useState('');
  const [mdCategory, setMdCategory] = useState('新导入单词');
  const [importNotice, setImportNotice] = useState('');
  const mdFileRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(
    () => Array.from(new Set(words.map((w) => w.category))),
    [words]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words.filter((w) => {
      if (categoryFilter !== 'ALL' && w.category !== categoryFilter) return false;
      const p = progressMap[w.id];
      if (statusFilter === 'new' && p && p.status !== 'new') return false;
      if (statusFilter === 'learning' && (!p || (p.status !== 'learning' && p.status !== 'review'))) return false;
      if (statusFilter === 'mastered' && p?.status !== 'mastered') return false;
      if (statusFilter === 'stubborn' && !isStubbornWord(p)) return false;
      if (q) {
        return (
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [words, progressMap, query, categoryFilter, statusFilter]);

  const openAdd = () => {
    setEditingWord(null);
    setFormWord('');
    setFormCategory(categoryFilter !== 'ALL' ? categoryFilter : '日常');
    setFormPhoneticUs('');
    setFormPhoneticUk('');
    setFormMeaning('');
    setFormExEn('');
    setFormExZh('');
    setFormTips('');
    setShowAddModal(true);
  };

  const openEdit = (w: WordItem) => {
    setEditingWord(w);
    setFormWord(w.word);
    setFormCategory(w.category);
    setFormPhoneticUs(w.phoneticUs || '');
    setFormPhoneticUk(w.phoneticUk || '');
    setFormMeaning(w.meaning);
    setFormExEn(w.examples[0]?.en || '');
    setFormExZh(w.examples[0]?.zh || '');
    setFormTips(w.tips.join('\n'));
    setShowAddModal(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formWord.trim() || !formMeaning.trim()) return;

    const existingExamples = editingWord ? editingWord.examples.slice(1) : [];
    const examples = formExEn.trim()
      ? [{ en: formExEn.trim(), zh: formExZh.trim() }, ...existingExamples]
      : editingWord?.examples || [];

    onUpsertWord({
      id: editingWord?.id,
      word: formWord.trim(),
      category: formCategory.trim() || '日常',
      phoneticUs: formPhoneticUs.trim() || undefined,
      phoneticUk: formPhoneticUk.trim() || undefined,
      partOfSpeech: editingWord?.partOfSpeech,
      meaning: formMeaning.trim(),
      examples,
      relatedWords: editingWord?.relatedWords || [],
      collocations: editingWord?.collocations || [],
      similarWords: editingWord?.similarWords || [],
      tips: formTips
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    });

    setShowAddModal(false);
  };

  const runMarkdownImport = (text: string) => {
    if (!text.trim()) return;
    const res = onImportMarkdown(text, mdCategory.trim() || '新导入单词');
    const passageTip = res.addedPassages > 0 ? `，新增 ${res.addedPassages} 篇短文` : '';
    setImportNotice(`导入完成：新增 ${res.added} 个单词，更新 ${res.updated} 个已有词${passageTip}（原有复习进度已保留）`);
    if (res.added + res.updated + res.addedPassages > 0) {
      setMdInput('');
    }
  };

  const handleImportSubmit = () => {
    runMarkdownImport(mdInput);
  };

  const handleMdFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      runMarkdownImport(content);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索单词、中文释义或场景..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none"
          >
            <option value="ALL">全部场景 ({words.length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none"
          >
            <option value="ALL">全部状态</option>
            <option value="new">未开始</option>
            <option value="learning">学习中</option>
            <option value="mastered">已掌握</option>
            <option value="stubborn">顽固词</option>
          </select>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>导入 MD</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增单词</span>
          </button>
        </div>
      </div>

      {/* Results count */}
      <div className="text-xs text-slate-500">
        当前显示 <strong className="text-slate-800">{filtered.length}</strong> 个词条（双端修改后将自动同步至云端）
      </div>

      {/* Word Cards List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filtered.map((w) => {
          const p = progressMap[w.id];
          const stubborn = isStubbornWord(p);
          return (
            <div
              key={w.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-brand-200"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{w.word}</h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {w.category}
                      </span>
                      {p?.status === 'mastered' && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          已掌握
                        </span>
                      )}
                      {stubborn && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          顽固词
                        </span>
                      )}
                    </div>
                    {(w.phoneticUs || w.phoneticUk) && (
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        {w.phoneticUs && `美 ${w.phoneticUs}`}
                        {w.phoneticUk && w.phoneticUk !== w.phoneticUs ? `  ·  英 ${w.phoneticUk}` : ''}
                      </div>
                    )}
                  </div>

                  <AudioButtons
                    text={w.word}
                    compact
                    defaultAccent={defaultAccent}
                  />
                </div>

                <p className="mt-2 line-clamp-2 text-sm text-slate-700">{w.meaning}</p>

                {w.examples[0] && (
                  <p className="mt-2 line-clamp-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500">
                    {w.examples[0].en}
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-400">
                <span>
                  {w.examples.length} 例句 · {w.similarWords.length} 易混 · {w.tips.length} 提示
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(w)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600"
                    title="编辑"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`确定删除单词「${w.word}」吗？`)) {
                        onDeleteWord(w.id);
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingWord ? `编辑单词：${editingWord.word}` : '新增单词'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">英文单词 *</label>
                  <input
                    required
                    value={formWord}
                    onChange={(e) => setFormWord(e.target.value)}
                    placeholder="例如：resilient"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">场景分类</label>
                  <input
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="例如：工作相关"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">美式音标</label>
                  <input
                    value={formPhoneticUs}
                    onChange={(e) => setFormPhoneticUs(e.target.value)}
                    placeholder="/rɪˈzɪliənt/"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">英式音标</label>
                  <input
                    value={formPhoneticUk}
                    onChange={(e) => setFormPhoneticUk(e.target.value)}
                    placeholder="/rɪˈzɪliənt/"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">中文释义 *</label>
                <textarea
                  required
                  rows={2}
                  value={formMeaning}
                  onChange={(e) => setFormMeaning(e.target.value)}
                  placeholder="adj. 有弹性的；能迅速恢复的"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">英文例句</label>
                <input
                  value={formExEn}
                  onChange={(e) => setFormExEn(e.target.value)}
                  placeholder="Children are often very resilient."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">中文例句</label>
                <input
                  value={formExZh}
                  onChange={(e) => setFormExZh(e.target.value)}
                  placeholder="孩子们通常具有很强的适应能力。"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  记忆口诀 / 避坑提示（每行一条）
                </label>
                <textarea
                  rows={3}
                  value={formTips}
                  onChange={(e) => setFormTips(e.target.value)}
                  placeholder="写下你的助记技巧或易错点..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-600 px-5 py-2 text-xs font-bold text-white hover:bg-brand-700"
                >
                  保存单词
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Markdown Bulk Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">粘贴 Markdown 批量导入</h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-slate-500">
              完全兼容你手稿里的 3 种 Markdown 笔记格式（支持 `## 场景`、`- **word**`、`**word**` 与双语短文）。重复词会自动合并更新，<strong>不会清空你已有的背诵进度</strong>。
            </p>

            {/* File upload shortcut */}
            <div className="mb-4 rounded-2xl border border-dashed border-brand-300 bg-brand-50/50 p-4 text-center">
              <button
                type="button"
                onClick={() => mdFileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
              >
                <FileText className="h-4 w-4" />
                <span>直接选择 .md 文件一键增量导入</span>
              </button>
              <p className="mt-1.5 text-[11px] text-slate-500">
                以后更新了《记忆单词手稿.md》，直接选中它即可把新词自动同步进来
              </p>
              <input
                ref={mdFileRef}
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                onChange={handleMdFileUpload}
                className="hidden"
              />
            </div>

            <div className="mb-3 flex items-center gap-2 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              <span>或者直接粘贴新整理的 Markdown 片段</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="mb-3">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                默认场景（若粘贴内容未写 `## 标题` 时生效）
              </label>
              <input
                value={mdCategory}
                onChange={(e) => setMdCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <textarea
              rows={9}
              value={mdInput}
              onChange={(e) => setMdInput(e.target.value)}
              placeholder={`直接粘贴你的单词笔记，例如：\n## 机场相关\n- **boarding pass**\n  - 音标: /ˈbɔːrdɪŋ pæs/\n  - 中文: 登机牌\n  - 英文例句: Please show your boarding pass.\n  - 中文例句: 请出示您的登机牌。`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-brand-500 focus:bg-white"
            />

            {importNotice && (
              <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                {importNotice}
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="rounded-xl bg-brand-600 px-5 py-2 text-xs font-bold text-white hover:bg-brand-700"
              >
                解析并导入词库
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
