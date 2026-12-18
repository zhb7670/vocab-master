import {
  Check,
  Cloud,
  Copy,
  Download,
  RefreshCw,
  Upload,
  Volume2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { SupabaseConfig, UserSettings } from '../types/vocab';
import { SUPABASE_SQL_SCHEMA } from '../utils/supabaseSync';

interface SettingsViewProps {
  settings: UserSettings;
  onChangeSettings: (next: UserSettings) => void;
  supabaseConfig: SupabaseConfig;
  onChangeSupabaseConfig: (next: SupabaseConfig) => void;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error';
  syncMessage: string;
  lastSyncedAt: number;
  onManualSync: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
}

export function SettingsView({
  settings,
  onChangeSettings,
  supabaseConfig,
  onChangeSupabaseConfig,
  syncStatus,
  syncMessage,
  lastSyncedAt,
  onManualSync,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopiedSql(true);
    window.setTimeout(() => setCopiedSql(false), 2000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportBackup(String(reader.result || ''));
        window.alert('备份恢复成功！');
      } catch {
        window.alert('备份文件格式不正确，请确认是 VocabFlow 导出的 JSON 文件。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-8">
      {/* Study & Pronunciation Settings */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Volume2 className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-bold text-slate-900">发音与学习偏好</h2>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-semibold text-slate-800">默认自动朗读口音</div>
              <div className="text-xs text-slate-400">卡片上始终同时提供美式/英式双按钮</div>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, defaultAccent: 'us' })}
                className={`rounded-lg px-3 py-1.5 ${
                  settings.defaultAccent === 'us'
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                美式 (US)
              </button>
              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, defaultAccent: 'uk' })}
                className={`rounded-lg px-3 py-1.5 ${
                  settings.defaultAccent === 'uk'
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                英式 (UK)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="font-semibold text-slate-800">切卡时自动播放发音</div>
              <div className="text-xs text-slate-400">听觉 + 视觉双重记忆效果更好</div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoPlayAudio}
              onChange={(e) => onChangeSettings({ ...settings, autoPlayAudio: e.target.checked })}
              className="h-5 w-5 accent-brand-600"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="font-semibold text-slate-800">卡片正面显示音标</div>
              <div className="text-xs text-slate-400">辅助拼读与音形对应</div>
            </div>
            <input
              type="checkbox"
              checked={settings.showPhoneticOnFront}
              onChange={(e) =>
                onChangeSettings({ ...settings, showPhoneticOnFront: e.target.checked })
              }
              className="h-5 w-5 accent-brand-600"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="font-semibold text-slate-800">每日新激活旧词上限</div>
              <div className="text-xs text-slate-400">建议 10~20 词，细水长流不易放弃</div>
            </div>
            <input
              type="number"
              min={5}
              max={100}
              value={settings.dailyNewLimit}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  dailyNewLimit: Math.max(5, Number(e.target.value) || 15),
                })
              }
              className="w-20 rounded-xl border border-slate-200 px-3 py-1.5 text-center font-semibold outline-none focus:border-brand-500"
            />
          </div>
        </div>
      </section>

      {/* Supabase Cloud Sync */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold text-slate-900">手机 + 电脑实时云端同步（Supabase）</h2>
          </div>
          {lastSyncedAt > 0 && (
            <span className="text-[11px] text-slate-400">
              上次同步：{new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
        <p className="mb-4 text-xs leading-relaxed text-slate-500">
          在电脑和手机上填入相同的 Supabase 参数与个人同步口令，两端的复习进度、新增单词和笔记修改会自动双向合并（离线也可使用，联网后自动同步）。
        </p>

        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Supabase Project URL
            </label>
            <input
              value={supabaseConfig.url}
              onChange={(e) =>
                onChangeSupabaseConfig({ ...supabaseConfig, url: e.target.value })
              }
              placeholder="https://xxxxxxxx.supabase.co"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Supabase Anon Public Key
            </label>
            <input
              type="password"
              value={supabaseConfig.anonKey}
              onChange={(e) =>
                onChangeSupabaseConfig({ ...supabaseConfig, anonKey: e.target.value })
              }
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              个人同步口令（自定义一串复杂字符，手机和电脑填一样的即可）
            </label>
            <input
              value={supabaseConfig.syncCode}
              onChange={(e) =>
                onChangeSupabaseConfig({ ...supabaseConfig, syncCode: e.target.value })
              }
              placeholder="例如：my-vocab-secret-2026"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onManualSync}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>{syncStatus === 'syncing' ? '正在同步...' : '立即双向同步'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {showSql ? '收起建表 SQL' : '查看首次建表 SQL'}
            </button>
          </div>

          {syncMessage && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-medium ${
                syncStatus === 'error'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {syncMessage}
            </div>
          )}

          {showSql && (
            <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3.5 text-slate-100">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  在 Supabase 控制台 → SQL Editor 粘贴运行一次即可
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  {copiedSql ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedSql ? '已复制' : '复制 SQL'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-indigo-200">
                {SUPABASE_SQL_SCHEMA}
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* Local JSON Backup */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">本地数据备份与迁移</h2>
        <p className="mt-1 text-xs text-slate-500">
          随时导出全部词库和学习进度为 JSON 文件，换设备或重置前一键恢复。
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-brand-600" />
            <span>导出 JSON 备份</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-emerald-600" />
            <span>从 JSON 恢复</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </section>
    </div>
  );
}
