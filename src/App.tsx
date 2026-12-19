import {
  BookMarked,
  BookOpenText,
  Brain,
  Cloud,
  CloudOff,
  Home,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { LibraryView } from './components/LibraryView';
import { ReadingView } from './components/ReadingView';
import { SettingsView } from './components/SettingsView';
import { StudyView } from './components/StudyView';
import { useVocabStore } from './hooks/useVocabStore';
import type { ActiveTab, StudyMode } from './types/vocab';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: '首页', icon: Home },
  { id: 'study', label: '背单词', icon: Brain },
  { id: 'library', label: '词库', icon: BookMarked },
  { id: 'reading', label: '短文', icon: BookOpenText },
  { id: 'settings', label: '同步', icon: Settings },
];

export default function App() {
  const store = useVocabStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [studyCategory, setStudyCategory] = useState<string>('ALL');
  const [studyMode, setStudyMode] = useState<StudyMode>('flashcard');

  const handleStartStudy = (category: string, mode: StudyMode = 'flashcard') => {
    setStudyCategory(category);
    setStudyMode(mode);
    setActiveTab('study');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:h-16 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <img src="./icon.svg" alt="VocabFlow" className="h-8 w-8 rounded-lg shadow-sm" />
            <div>
              <div className="text-base font-extrabold tracking-tight text-slate-900">
                VocabFlow
              </div>
              <div className="hidden text-[10px] font-medium text-slate-400 sm:block">
                个人抗遗忘记词本 · 双端同步
              </div>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  activeTab === id
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          {/* Cloud Sync Quick Status */}
          <div className="flex items-center gap-2">
            {store.isCloudEnabled ? (
              <button
                type="button"
                onClick={() => store.triggerSync()}
                disabled={store.syncStatus === 'syncing'}
                title={store.syncMessage || '点击立即与云端同步'}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  store.syncStatus === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                {store.syncStatus === 'syncing' ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Cloud className="h-3.5 w-3.5" />
                )}
                <span>
                  {store.syncStatus === 'syncing'
                    ? '同步中'
                    : store.isDualCloud
                    ? '双云同步'
                    : '云同步'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                <CloudOff className="h-3.5 w-3.5" />
                <span>本地模式</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6 md:pb-10">
        {store.magicImported && (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-xs font-semibold text-emerald-800 shadow-sm">
            已通过一键同步链接自动配置云端同步，正在拉取你的最新词库与复习记录！（地址栏已自动清除密钥）
          </div>
        )}
        {activeTab === 'dashboard' && (
          <DashboardView
            words={store.words}
            progressMap={store.progressMap}
            dailyLogs={store.dailyLogs}
            stats={store.stats}
            dailyNewLimit={store.settings.dailyNewLimit}
            onStartStudy={handleStartStudy}
          />
        )}

        {activeTab === 'study' && (
          <StudyView
            words={store.words}
            progressMap={store.progressMap}
            settings={store.settings}
            todayNewCount={store.stats.todayNew}
            initialCategory={studyCategory}
            initialMode={studyMode}
            onRate={store.recordReview}
            onPromoteRelated={store.promoteRelatedWord}
            onBack={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            words={store.words}
            progressMap={store.progressMap}
            defaultAccent={store.settings.defaultAccent}
            onUpsertWord={store.upsertWord}
            onDeleteWord={store.deleteWord}
            onImportMarkdown={store.importMarkdown}
          />
        )}

        {activeTab === 'reading' && (
          <ReadingView
            passages={store.passages}
            defaultAccent={store.settings.defaultAccent}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={store.settings}
            onChangeSettings={store.setSettings}
            gistConfig={store.gistConfig}
            onChangeGistConfig={store.setGistConfig}
            supabaseConfig={store.supabaseConfig}
            onChangeSupabaseConfig={store.setSupabaseConfig}
            gistStatus={store.gistStatus}
            gistMessage={store.gistMessage}
            supabaseStatus={store.supabaseStatus}
            supabaseMessage={store.supabaseMessage}
            lastSyncedAt={store.lastSyncedAt}
            onSyncGithub={() => store.triggerSync('github')}
            onSyncSupabase={() => store.triggerSync('supabase')}
            onExportBackup={store.exportBackupJson}
            onImportBackup={store.importBackupJson}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active ? 'text-brand-600' : 'text-slate-400'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
