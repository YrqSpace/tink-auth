// 本地 UI 冒烟测试：需要先 npm run dev，并且本机装有 Brave / Chrome。
// 用法：node scripts/ui-check.mjs
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, ".preview");
await mkdir(outDir, { recursive: true });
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

const base = process.env.PREVIEW_URL || "http://localhost:3000/__demo";
const errors = [];
const context = await chromium.launchPersistentContext(join(outDir, "brave-profile"), {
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
  // 负向用例（未过验证码 403、密码错误 401）是预期结果，浏览器会记一条资源加载错误
  if (/Failed to load resource: the server responded with a status of (400|401|403|404|422)/.test(text)) return;
  errors.push(`console: ${text}`);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("dialog", (dialog) => dialog.accept());

const shot = async (name, options = {}) => {
  await page.screenshot({ path: join(outDir, name), ...options });
  console.log("screenshot:", name);
};

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForSelector('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.waitForSelector("[data-tk-draft], .tk-editor-locked");
await page.waitForTimeout(500);
await shot("01-home-light.png", { fullPage: true });

// 登录弹窗
await page.click('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.waitForSelector(".tk-modal.is-open");
await page.waitForTimeout(350);
await shot("02-login-modal.png");

// 注册
await page.click('[data-tk-tab="register"]');
const email = `ui-${Date.now()}@example.com`;
const nickname = "小鲸鱼测试员";
await page.fill('#tk-name', nickname);
await page.fill('#tk-email', email);
await page.fill('#tk-password', "testpass123");
if (!(await page.locator("[data-tk-submit]").isDisabled())) throw new Error("未完成人机验证时登录/注册按钮应禁用");
await page.click('[data-tk-auth-captcha] .tk-captcha-mock-main');
await page.waitForSelector('[data-tk-auth-captcha] .tk-captcha-mock.is-verified');
if (await page.locator("[data-tk-submit]").isDisabled()) throw new Error("完成人机验证后登录/注册按钮应启用");
await page.waitForTimeout(200);
await shot("03-register-modal.png");
await page.click("[data-tk-submit]");
await page.waitForSelector(".tk-modal", { state: "hidden" });
await page.waitForSelector("[data-tink-auth-user] .tk-user");
const collapsedWidth = await page.locator("[data-tink-auth-user] .tk-user").evaluate((el) => el.getBoundingClientRect().width);
await page.hover("[data-tink-auth-user] .tk-user");
await page.waitForSelector("[data-tink-auth-user] .tk-user-name", { state: "visible" });
const navName = await page.textContent("[data-tink-auth-user] .tk-user-name");
if (navName.trim() !== nickname) throw new Error(`导航栏昵称不对: ${navName}`);
console.log(`注册并自动登录 OK: ${email}（胶囊收起 ${Math.round(collapsedWidth)}px，悬停展开）`);

// 全站 AI 聊天助手
await page.waitForSelector(".tk-ai-fab");
await page.click(".tk-ai-fab");
await page.waitForSelector(".tk-ai-panel:not([hidden])");
await page.fill(".tk-ai-input", "你好，介绍一下这个博客");
await page.click(".tk-ai-send");
await page.waitForFunction(() =>
  [...document.querySelectorAll(".tk-ai-msg.is-assistant .tk-ai-bubble")].some((el) =>
    el.textContent.includes("本地模拟"),
  ),
);
console.log("全站 AI 助手 OK");
await page.click(".tk-ai-close");
await page.waitForSelector(".tk-ai-panel", { state: "hidden" });

// 发评论：每次都要先点一下 Capcat 验证
await page.waitForSelector("[data-tk-draft]");
const suffix = Date.now();
const commentText = `第一条评论（${suffix}）：这套评论区真的能跑，登录态也是同一套。`;
await page.fill("[data-tk-draft]", commentText);
await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock-main");
if (!(await page.locator('[data-tk-action="submit-comment"]').isDisabled())) throw new Error("未完成人机验证时发表评论按钮应禁用");
await page.waitForTimeout(300);
await shot("04-comment-captcha.png", { fullPage: true });
await page.click("[data-tk-comment-captcha] .tk-captcha-mock-main");
await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock.is-verified");
if (await page.locator('[data-tk-action="submit-comment"]').isDisabled()) throw new Error("完成人机验证后发表评论按钮应启用");
await page.click('[data-tk-action="submit-comment"]');
const thread = page.locator(".tk-thread").filter({ hasText: commentText }).first();
await thread.locator(".tk-comment-text").filter({ hasText: commentText }).waitFor();
console.log("评论发表（点击 Capcat 验证）OK");

// 回复
await thread.locator('.tk-comment-actions [data-tk-action="reply"]').click();
await page.waitForSelector(".tk-reply-banner");
const replyText = `这是回复（${suffix}），同样走一遍风控验证。`;
await page.fill("[data-tk-draft]", replyText);
await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock-main");
await page.click("[data-tk-comment-captcha] .tk-captcha-mock-main");
await page.waitForSelector("[data-tk-comment-captcha] .tk-captcha-mock.is-verified");
await page.click('[data-tk-action="submit-comment"]');
await thread.locator(".tk-replies .tk-comment-text").filter({ hasText: replyText }).waitFor();
console.log("回复 OK");
await page.waitForTimeout(500);
await shot("05-comments-light.png", { fullPage: true });

// 深色模式
await page.click("#themeToggle");
await page.waitForTimeout(400);
await shot("06-home-dark.png", { fullPage: true });

// 删除回复
await thread.locator('.tk-replies [data-tk-action="delete"]').click();
await thread.locator(".tk-replies .tk-comment-text").filter({ hasText: replyText }).waitFor({ state: "detached" });
console.log("删除回复 OK");

// 退出
await page.hover("[data-tink-auth-user] .tk-user");
await page.click('[data-tink-auth-user] [data-tk-action="logout"]');
await page.waitForSelector('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.waitForSelector(".tk-editor-locked");
console.log("退出登录 OK");

// 重新登录
await page.click('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.waitForSelector(".tk-modal.is-open");
await page.fill("#tk-email", email);
await page.fill("#tk-password", "testpass123");
await page.click('[data-tk-auth-captcha] .tk-captcha-mock-main');
await page.waitForSelector('[data-tk-auth-captcha] .tk-captcha-mock.is-verified');
await page.click("[data-tk-submit]");
await page.waitForSelector(".tk-modal", { state: "hidden" });
await page.waitForSelector("[data-tink-auth-user] .tk-user");
await page.hover("[data-tink-auth-user] .tk-user");
await page.waitForSelector("[data-tink-auth-user] .tk-user-name", { state: "visible" });
await page.waitForSelector(".tk-own [data-tk-action=\"delete\"]");
console.log("重新登录并恢复评论归属 OK");

// 错误密码
await page.hover("[data-tink-auth-user] .tk-user");
await page.click('[data-tink-auth-user] [data-tk-action="logout"]');
await page.waitForSelector(".tk-editor-locked");
await page.click('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.fill("#tk-email", email);
await page.fill("#tk-password", "wrongpass123");
await page.click('[data-tk-auth-captcha] .tk-captcha-mock-main');
await page.waitForSelector('[data-tk-auth-captcha] .tk-captcha-mock.is-verified');
await page.click("[data-tk-submit]");
await page.waitForSelector("[data-tk-form-error]:not([hidden])");
const authError = await page.textContent("[data-tk-form-error]");
console.log("错误密码提示:", authError.trim());
await page.keyboard.press("Escape");
await page.waitForSelector(".tk-modal", { state: "hidden" });

// 手机端
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector(".tk-editor-locked");
await page.waitForTimeout(500);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
console.log("手机端横向溢出:", overflow, "px");
await shot("07-mobile.png", { fullPage: true });

await context.close();
if (errors.length) {
  console.error("浏览器报错：\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("UI 冒烟测试全部通过，无控制台错误。");
}
