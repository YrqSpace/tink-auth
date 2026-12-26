// 把 db/schema.sql 执行到 DATABASE_URL 指向的 Neon 数据库。
// 用法：在 .env 里填好 DATABASE_URL 后运行 npm run db:migrate
// 也可以不跑脚本，直接把 db/schema.sql 的内容粘贴到 Neon 控制台的 SQL Editor 执行。
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.DATABASE_URL) {
  console.error("缺少 DATABASE_URL：先复制 .env.example 为 .env 并填入 Neon 连接串。");
  process.exit(1);
}

const sql = await readFile(join(root, "db", "schema.sql"), "utf8");
const isLocal = /(?:localhost|127\.0\.0\.1)/.test(process.env.DATABASE_URL);
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
  max: 1,
  connectionTimeoutMillis: 15_000,
});

try {
  await pool.query(sql);
  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('user','session','account','verification','comments')
      ORDER BY table_name`,
  );
  console.log("数据库结构已就绪，现有表：" + rows.map((row) => row.table_name).join(", "));
} catch (error) {
  console.error("执行失败：" + (error?.message || error));
  process.exitCode = 1;
} finally {
  await pool.end();
}
