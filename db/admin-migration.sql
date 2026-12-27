-- TinkAuth 管理后台：给已有数据库补上管理员 / 封禁字段
-- 在 Neon 控制台（或 Vercel Storage → Neon → Query）执行一次即可，可重复执行。

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ban_reason text;
