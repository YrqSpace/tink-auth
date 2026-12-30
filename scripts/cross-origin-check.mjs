// 跨域自检：模拟博客在 http://localhost:1313、账号 API 在 http://localhost:3000，
// 验证 CORS、跨站 credentials 和 Cookie 是否真的能让同一个人保持登录。
// 需要先 npm run dev；本脚本会在 1313 端口临时起一个静态服务器。
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const devDir = join(root, "dev");
const outDir = join(root, ".preview");
await mkdir(join(outDir, "tmp"), { recursive: true });

const candidates = [
  process.env.BROWSER_PATH,
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const executablePath = candidates.find((item) => existsSync(item));
if (!executablePath) {
  console.error("没有找到可用的 Chromium 浏览器，请设置 BROWSER_PATH。");
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const html = (await readFile(join(devDir, "demo.html"), "utf8")).replace(
  'apiBase: "",',
  'apiBase: "http://localhost:3000",',
);
if (!html.includes('apiBase: "http://localhost:3000"')) {
  console.error("index.html 里的 apiBase 标记没找到");
  process.exit(1);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost:1313");
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(html);
      return;
    }
    const relative = decodeURIComponent(url.pathname);
    const isDevAsset = relative.startsWith("/dev/");
    const baseDir = isDevAsset ? devDir : publicDir;
    const assetPath = isDevAsset ? relative.slice(4) : relative;
    const filePath = resolve(baseDir, "." + normalize(assetPath));
    if (!filePath.startsWith(baseDir + sep)) throw new Error("forbidden");
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});
await new Promise((resolveListen, rejectListen) => {
  server.once("error", rejectListen);
  server.listen(1313, resolveListen);
});

const errors = [];
const context = await chromium.launchPersistentContext(join(outDir, "brave-profile-cors"), {
  executablePath,
  headless: true,
  viewport: { width: 1440, height: 1000 },
  locale: "zh-CN",
  env: { ...process.env, TEMP: join(outDir, "tmp"), TMP: join(outDir, "tmp") },
  args: ["--disable-crash-reporter", "--disable-breakpad", "--noerrdialogs"],
});
const page = context.pages()[0] || (await context.newPage());
page.on("console", (msg) => {
  if (msg.type() !== "error") return;
  const text = msg.text();
  if (/Failed to load resource: the server responded with a status of (400|401|403|404|422)/.test(text)) return;
  errors.push(`console: ${text}`);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

try {
  await page.goto("http://localhost:1313/", { waitUntil: "networkidle" });
  await page.waitForSelector('[data-tink-auth-user] [data-tk-action="open-login"]');
  console.log("跨域页面加载 OK：博客 http://localhost:1313 → API http://localhost:3000");

  await page.click('[data-tink-auth-user] [data-tk-action="open-login"]');
  await page.click('[data-tk-tab="register"]');
  const stamp = Date.now();
  const email = `cors-${stamp}@example.com`;
  const nickname = "跨域测试";
  await page.fill("#tk-name", nickname);
  await page.fill("#tk-email", email);
  await page.fill("#tk-password", "testpass123");
  await page.click('[data-tk-auth-captcha] .tk-captcha-mock-main');
  await page.waitForSelector('[data-tk-auth-captcha] .tk-captcha-mock.is-verified');
  await page.click("[data-tk-submit]");
  await page.waitForSelector("[data-tink-auth-user] .tk-user");
  await page.hover("[data-tink-auth-user] .tk-user");
  await page.waitForSelector("[data-tink-auth-user] .tk-user-name", { state: "visible" });
  console.log("跨域注册并自动登录 OK（预检 + CORS + Set-Cookie 生效）");

  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name.includes("session_token"));
  if (!session || !session.httpOnly) throw new Error("没有拿到 HttpOnly 的 session cookie");
  console.log(`Cookie OK：${session.name}，httpOnly=${session.httpOnly}，sameSite=${session.sameSite}，domain=${session.domain}`);

  const visibleCookie = await page.evaluate(() => document.cookie);
  if (visibleCookie.includes("session_token")) throw new Error("HttpOnly Cookie 不应被 JS 读到");

  const text = `跨域评论（${stamp}）：localhost:1313 的页面写进 localhost:3000 的评论区。`;
  await page.fill("[data-tk-draft]", text);
  await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock-main");
  await page.click("[data-tk-comment-captcha] .tk-captcha-mock-main");
  await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock.is-verified");
  await page.click('[data-tk-action="submit-comment"]');
  await page.locator(".tk-thread").filter({ hasText: text }).first().waitFor();
  console.log("跨域发评论 OK（点击 Capcat 验证后发表）");

  await page.screenshot({ path: join(outDir, "08-cross-origin.png"), fullPage: true });

  // 同一个浏览器打开 API 源上的页面，登录态应该还在（同一主机的 Cookie 不区分端口）
  await page.goto("http://localhost:3000/__demo", { waitUntil: "networkidle" });
  await page.waitForSelector("[data-tink-auth-user] .tk-user");
  await page.hover("[data-tink-auth-user] .tk-user");
  await page.waitForSelector("[data-tink-auth-user] .tk-user-name", { state: "visible" });
  const name = (await page.textContent("[data-tink-auth-user] .tk-user-name")).trim();
  if (name !== nickname) throw new Error("跨端口没有恢复登录态");
  console.log("在 API 源页面仍是已登录状态 OK");

  if (errors.length) throw new Error("浏览器报错：\n" + errors.join("\n"));
  console.log("跨域浏览器自检全部通过。");
} catch (error) {
  console.error("跨域自检失败：", error.message);
  process.exitCode = 1;
} finally {
  await context.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
