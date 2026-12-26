// 全项目共用一个 pg 连接池（Better Auth 和评论接口都用它）
import pg from "pg";

const { Pool } = pg;
const globalForDb = globalThis;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "缺少 DATABASE_URL：请在 .env（本地）或 Vercel 环境变量里填入 Neon 的 Pooled connection string。",
  );
}

export const pool =
  globalForDb.__tinkDbPool ||
  (globalForDb.__tinkDbPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  }));

if (!globalForDb.__tinkDbPoolErrorBound) {
  globalForDb.__tinkDbPoolErrorBound = true;
  pool.on("error", (error) => {
    console.error("[db] idle client error:", error.message);
  });
}
