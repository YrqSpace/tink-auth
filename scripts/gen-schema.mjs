// 用 PGlite 本地库让 Better Auth 生成它当前版本对应的建表 SQL。
// 用法：node scripts/gen-schema.mjs > /dev/null  （生成结果写入 db/better-auth.sql）
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pglite = new PGlite();
await pglite.waitReady;
const server = new PGLiteSocketServer({
  db: pglite,
  port: 54329,
  host: "127.0.0.1",
  maxConnections: 5,
});
await server.start();

process.env.DATABASE_URL = "postgresql://postgres@127.0.0.1:54329/postgres";
process.env.NODE_ENV = "development";
process.env.TURNSTILE_MOCK = "1";
process.env.SESSION_SECRET = "tink-auth-local-dev-secret-0123456789abcdef";

let auth;
try {
  ({ auth } = await import("../lib/auth.js"));
  const { getMigrations } = await import("better-auth/db/migration");
  const migrations = await getMigrations(auth.options);
  const sql = await migrations.compileMigrations();
  writeFileSync(join(root, "db", "better-auth.generated.sql"), sql, "utf8");
  console.log(sql);
} finally {
  try {
    await auth?.options?.database?.end?.();
  } catch {
    // 本地生成脚本，忽略连接关闭时的提示
  }
  await server.stop();
  await pglite.close();
}
