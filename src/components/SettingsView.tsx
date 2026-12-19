import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  QrCode,
  RefreshCw,
  Upload,
  Volume2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import type { GistConfig, SupabaseConfig, UserSettings } from '../types/vocab';
import { GITHUB_TOKEN_CREATE_URL, isGistConfigured } from '../utils/gistSync';
import { buildMagicSyncUrl } from '../utils/magicLink';
import { isSupabaseConfigured, SUPABASE_SQL_SCHEMA } from '../utils/supabaseSync';

interface SettingsViewProps {
  settings: UserSettings;
  onChangeSettings: (next: UserSettings) => void;
  gistConfig: GistConfig;
  onChangeGistConfig: (next: GistConfig) => void;
  supabaseConfig: SupabaseConfig;
  onChangeSupabaseConfig: (next: SupabaseConfig) => void;
  gistStatus: 'idle' | 'syncing' | 'success' | 'error';
  gistMessage: string;
  supabaseStatus: 'idle' | 'syncing' | 'success' | 'error';
  supabaseMessage: string;
  lastSyncedAt: number;
  onSyncGithub: () => void;
  onSyncSupabase: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
}

export function SettingsView({
  settings,
  onChangeSettings,
  gistConfig,
  onChangeGistConfig,
  supabaseConfig,
  onChangeSupabaseConfig,
  gistStatus,
  gistMessage,
  supabaseStatus,
  supabaseMessage,
  lastSyncedAt,
  onSyncGithub,
  onSyncSupabase,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const [showSupabase, setShowSupabase] = useState(true);
  const [copiedMagic, setCopiedMagic] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const hasAnyCloud = isGistConfigured(gistConfig) || isSupabaseConfigured(supabaseConfig);

  useEffect(() => {
    if (!showQr || !hasAnyCloud) {
      setQrDataUrl('');
      return;
    }
    const url = buildMagicSyncUrl(gistConfig, supabaseConfig);
    QRCode.toDataURL(url, { width: 220, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [showQr, hasAnyCloud, gistConfig, supabaseConfig]);

  const handleCopyMagicLink = async () => {
    if (!hasAnyCloud) return;
    const url = buildMagicSyncUrl(gistConfig, supabaseConfig);
    await navigator.clipboard.writeText(url);
    setCopiedMagic(true);
    window.setTimeout(() => setCopiedMagic(false), 2500);
  };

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
      {/* One-Click Magic Sync Link & Offline QR Code */}
      {hasAnyCloud && (
        <section className="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-brand-50/40 p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-emerald-600 p-1.5 text-white">
              <Link2 className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              换设备 / 新浏览器：一键免配置同步（零输入）
            </h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            把下方专属链接存为书签或发到微信「文件传输助手」，或直接用手机扫码打开——新浏览器会<strong>自动导入当前所有同步配置并秒拉最新记录</strong>，随后自动清除地址栏密钥（纯本地解码，不经过第三方服务器）。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyMagicLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-95"
            >
              {copiedMagic ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copiedMagic ? '已复制专属同步链接！' : '复制一键同步链接'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <QrCode className="h-4 w-4 text-brand-600" />
              <span>{showQr ? '收起手机二维码' : '显示手机扫码二维码'}</span>
            </button>
          </div>

          {showQr && qrDataUrl && (
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4">
              <img src={qrDataUrl} alt="一键同步二维码" className="h-48 w-48 rounded-lg" />
              <p className="mt-2 text-[11px] text-slate-500">
                手机微信或相机扫码，在浏览器中打开即可 0 秒同步（二维码纯本地生成，请勿分享给他人）
              </p>
            </div>
          )}
        </section>
      )}

      {/* Primary: GitHub Secret Gist Sync */}
      <section className="rounded-3xl border-2 border-brand-200 bg-white p-5 shadow-card sm:p-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-slate-900 p-1.5 text-white">
              <KeyRound className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              GitHub 私有 Gist 云同步（推荐 · 手机电脑互通）
            </h2>
          </div>
          {lastSyncedAt > 0 && (
            <span className="text-[11px] text-slate-400">
              上次同步：{new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <p className="mb-4 text-xs leading-relaxed text-slate-500">
          无需注册任何新账号！你的单词库、复习进度和打卡记录会加密存放在你自己的 GitHub <strong>私有 Gist</strong> 中（仅自己可见）。手机和电脑填入<strong>同一个 Token</strong> 即可自动查找并实时双向同步。
        </p>

        {/* Step-by-step quick guide */}
        <div className="mb-4 rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-600 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>第 1 步：</strong>点击右侧按钮生成专属 Token（已自动勾选 <code className="rounded bg-slate-200 px-1">gist</code> 权限，滑到底部点 <strong>Generate token</strong> 复制）
            </span>
            <a
              href={GITHUB_TOKEN_CREATE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
            >
              <span>一键生成 GitHub Token</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div>
            <strong>第 2 步：</strong>把复制的 <code className="rounded bg-slate-200 px-1">ghp_...</code> 粘贴到下方输入框，点击 <strong>立即双向同步</strong>（换新设备时也只需填这一个 Token）。
          </div>
        </div>

        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              GitHub Personal Access Token（仅需 gist 权限）
            </label>
            <input
              type="password"
              value={gistConfig.token}
              onChange={(e) =>
                onChangeGistConfig({ ...gistConfig, token: e.target.value })
              }
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {gistConfig.gistId && (
            <div className="text-[11px] text-slate-400">
              已自动绑定私有 Gist ID：<span className="font-mono text-slate-600">{gistConfig.gistId}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onSyncGithub}
              disabled={gistStatus === 'syncing' || !gistConfig.token.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${gistStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>{gistStatus === 'syncing' ? '正在同步 GitHub...' : '立即同步 GitHub'}</span>
            </button>
          </div>

          {gistMessage && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                gistStatus === 'error'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {gistMessage}
            </div>
          )}
        </div>
      </section>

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

      {/* Collapsible Advanced Option: Supabase Cloud Sync */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <button
          type="button"
          onClick={() => setShowSupabase((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-slate-400" />
            <span className="text-sm font-bold text-slate-700">
              双云互备：Supabase 云数据库同步（可与 GitHub 共存）
            </span>
          </div>
          {showSupabase ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showSupabase && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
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
                个人同步口令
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSyncSupabase}
                disabled={supabaseStatus === 'syncing'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${supabaseStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>{supabaseStatus === 'syncing' ? '正在同步 Supabase...' : '立即同步 Supabase'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSql((v) => !v)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {showSql ? '收起建表 SQL' : '查看首次建表 SQL'}
              </button>
            </div>

            {supabaseMessage && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  supabaseStatus === 'error'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {supabaseMessage}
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
        )}
      </section>
    </div>
  );
}
