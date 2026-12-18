# VocabFlow 手机 + 电脑双端云同步部署指南（全程免费，约 5 分钟）

## 第 1 步：创建免费 Supabase 云数据库（2 分钟）
1. 打开 https://supabase.com 注册/登录，点击 **New Project** 创建一个免费项目。
2. 进入项目左侧 **SQL Editor**，粘贴以下建表语句并点击 **Run**（也可以在应用内「同步」页面一键复制）：
   ```sql
   create table if not exists vocab_sync_buckets (
     sync_code text primary key,
     words_json jsonb not null default '[]'::jsonb,
     progress_json jsonb not null default '{}'::jsonb,
     logs_json jsonb not null default '{}'::jsonb,
     updated_at timestamptz not null default now()
   );

   alter table vocab_sync_buckets enable row level security;

   drop policy if exists "allow_sync_bucket_all" on vocab_sync_buckets;
   create policy "allow_sync_bucket_all"
     on vocab_sync_buckets
     for all
     using (true)
     with check (true);
   ```
3. 点击左侧 **Project Settings → API**，复制：
   - **Project URL**
   - **anon public key**

## 第 2 步：免费部署到 Vercel（2 分钟）
1. 将 `vocab-master` 目录上传到 GitHub（或直接在本机运行 `npx vercel`）。
2. 在 https://vercel.com 导入该仓库，框架自动识别为 **Vite**。
3. 在 Vercel 的 **Environment Variables** 中添加：
   - `VITE_SUPABASE_URL` = 你的 Project URL
   - `VITE_SUPABASE_ANON_KEY` = 你的 anon public key
4. 点击 **Deploy**，几秒后你会获得一个 HTTPS 网址（如 `https://vocab-flow-xxx.vercel.app`）。

## 第 3 步：手机 + 电脑双端使用
1. **电脑和手机**同时打开你的 Vercel 网址，进入底部/顶部 **「同步」** 页面。
2. 在「个人同步口令」里输入一串你自己记得住的复杂口令（例如 `zhb-vocab-2026`），点击 **「立即双向同步」**。
3. **手机端变成 App**：
   - iPhone Safari：点底部分享图标 → **添加到主屏幕**
   - Android Chrome / Edge：点右上角菜单 → **添加到主屏幕 / 安装应用**
4. 之后你在手机或电脑任意一端刷单词、新增单词、或者粘贴 Markdown 批量导入，都会在 3 秒内自动双向同步到另一端！
