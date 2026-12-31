// 本地预览服务器：不用 Neon、不用 Capcat，也能把注册/登录/评论完整跑一遍。
// 用法：npm run dev  →  http://localhost:3000
// 数据存在 .data/pglite（本地文件数据库，删掉即重置）；生产环境请用 Vercel + Neon。
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const envFile = join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const port = Number(process.env.PORT || 3000);
const publicDir = join(root, "public");
const devDir = join(root, "dev");
const dataDir = join(root, ".data", "pglite");

// 必须在 import lib/auth.js 和各个 API handler 之前把环境变量定好
process.env.NODE_ENV = "development";
process.env.PORT = String(port);
process.env.CAPCAT_MOCK = "1";
process.env.CAPCAT_AUTH_SITE_KEY = "local-dev-capcat-auth-key";
process.env.CAPCAT_AUTH_SECRET = "local-dev-capcat-auth-secret";
process.env.CAPCAT_COMMENT_SITE_KEY = "local-dev-capcat-comment-key";
process.env.CAPCAT_COMMENT_SECRET = "local-dev-capcat-comment-secret";
process.env.AI_MOCK = "1";
process.env.SESSION_SECRET ||= "tink-auth-local-dev-secret-0123456789abcdef";
process.env.SITE_URL ||= `http://localhost:${port}`;
process.env.BETTER_AUTH_URL = `http://localhost:${port}`;
delete process.env.VERCEL;
delete process.env.VERCEL_URL;
delete process.env.VERCEL_ENV;

const { PGlite } = await import("@electric-sql/pglite");
const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");

await mkdir(dataDir, { recursive: true });
const pglite = new PGlite(dataDir);
await pglite.waitReady;
const schema = await readFile(join(root, "db", "schema.sql"), "utf8");
await pglite.exec(schema);

// PGlite 以 Postgres 线协议暴露到本地端口，这样线上用的 pg 驱动可以原样复用
let pgServer;
let pgPort = 0;
for (let candidate = Number(process.env.DEV_PG_PORT || 54329); candidate < 54345; candidate++) {
  const server = new PGLiteSocketServer({
    db: pglite,
    port: candidate,
    host: "127.0.0.1",
    maxConnections: 5,
  });
  try {
    await server.start();
    pgServer = server;
    pgPort = candidate;
    break;
  } catch {
    try {
      await server.stop();
    } catch {
      // ignore
    }
  }
}
if (!pgServer) {
  console.error("本地数据库端口全部被占用，无法启动。");
  process.exit(1);
}
process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${pgPort}/postgres`;

const { default: authHandler } = await import("./api/auth/[...all].js");
const { default: configHandler } = await import("./api/config.js");
const { default: commentsHandler } = await import("./api/comments/index.js");
const { default: commentItemHandler } = await import("./api/comments/[id].js");
const { default: profileHandler } = await import("./api/profile.js");
const { default: aiChatHandler } = await import("./api/ai/chat.js");
const { default: aiReplyHandler } = await import("./api/ai/comment-reply.js");
const { default: adminMeHandler } = await import("./api/admin/me.js");
const { default: adminCommentsHandler } = await import("./api/admin/comments/index.js");
const { default: adminCommentItemHandler } = await import("./api/admin/comments/[id].js");
const { default: adminUsersHandler } = await import("./api/admin/users/index.js");
const { default: adminUserItemHandler } = await import("./api/admin/users/[id].js");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

async function readRaw(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function handleCapcatMock(req, res) {
  const raw = await readRaw(req);
  let data = {};
  try {
    data = JSON.parse(raw);
  } catch {
    data = Object.fromEntries(new URLSearchParams(raw));
  }
  const ok =
    data.response === "local-dev-token" &&
    typeof data.secret === "string" &&
    (data.secret === process.env.CAPCAT_AUTH_SECRET || data.secret === process.env.CAPCAT_COMMENT_SECRET);
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      success: ok,
      "error-codes": ok ? [] : ["invalid-solution"],
    }),
  );
}

async function serveStatic(req, res, pathname, baseDir = publicDir) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  if (relative === "/") relative = "/index.html";
  const filePath = resolve(baseDir, "." + normalize(relative));
  if (filePath !== baseDir && !filePath.startsWith(baseDir + sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("not a file");
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
  }
}

const server = createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://localhost:${port}`);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  const pathname = url.pathname;
  req.query = Object.fromEntries(url.searchParams.entries());

  try {
    if (pathname === "/__dev/capcat/siteverify" && req.method === "POST") {
      await handleCapcatMock(req, res);
      return;
    }
    if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
      await authHandler(req, res);
      return;
    }
    if (pathname === "/api/config") {
      await configHandler(req, res);
      return;
    }
    if (pathname === "/api/ai/chat") {
      await aiChatHandler(req, res);
      return;
    }
    if (pathname === "/api/ai/comment-reply") {
      await aiReplyHandler(req, res);
      return;
    }
    if (pathname === "/api/profile") {
      await profileHandler(req, res);
      return;
    }
    if (pathname === "/api/comments" || pathname === "/api/comments/") {
      await commentsHandler(req, res);
      return;
    }
    const itemMatch = pathname.match(/^\/api\/comments\/([^/]+)\/?$/);
    if (itemMatch) {
      req.query = { ...req.query, id: decodeURIComponent(itemMatch[1]) };
      await commentItemHandler(req, res);
      return;
    }
    if (pathname === "/api/admin/me") {
      await adminMeHandler(req, res);
      return;
    }
    if (pathname === "/api/admin/comments" || pathname === "/api/admin/comments/") {
      await adminCommentsHandler(req, res);
      return;
    }
    const adminCommentMatch = pathname.match(/^\/api\/admin\/comments\/([^/]+)\/?$/);
    if (adminCommentMatch) {
      req.query = { ...req.query, id: decodeURIComponent(adminCommentMatch[1]) };
      await adminCommentItemHandler(req, res);
      return;
    }
    if (pathname === "/api/admin/users" || pathname === "/api/admin/users/") {
      await adminUsersHandler(req, res);
      return;
    }
    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/?$/);
    if (adminUserMatch) {
      req.query = { ...req.query, id: decodeURIComponent(adminUserMatch[1]) };
      await adminUserItemHandler(req, res);
      return;
    }
    if (pathname.startsWith("/api/")) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, code: "NOT_FOUND", message: "接口不存在" }));
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") {
      // 仿博客演示页只在本机开发服务器提供，不随 Vercel 部署
      if (pathname === "/__demo" || pathname === "/__demo/") {
        await serveStatic(req, res, "/demo.html", devDir);
        return;
      }
      if (pathname.startsWith("/dev/")) {
        await serveStatic(req, res, pathname.slice(4), devDir);
        return;
      }
      await serveStatic(req, res, pathname);
      return;
    }
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
  } catch (error) {
    console.error("[dev-server] error:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, code: "INTERNAL_ERROR", message: "本地服务出错，看终端日志" }));
    } else {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
  }
});

server.listen(port, () => {
  console.log("");
  console.log("  tink-auth 本地预览已启动");
  console.log(`  状态页： http://localhost:${port}`);
  console.log(`  演示页： http://localhost:${port}/__demo   （仅本机开发，不随 Vercel 部署）`);
  console.log(`  数据库： PGlite 本地文件（端口 ${pgPort}），数据在 .data/pglite`);
  console.log("  验证码： 本地模拟 Capcat；AI： 本地模拟回复，无需联网、无需任何 key");
  console.log("  按 Ctrl+C 停止");
  console.log("");
});

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  server.close();
  try {
    await pgServer.stop();
  } catch {
    // ignore
  }
  try {
    await pglite.close();
  } catch {
    // ignore
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
