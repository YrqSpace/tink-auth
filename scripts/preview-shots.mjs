// 生成干净的预览截图（非测试）：node scripts/preview-shots.mjs
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, ".preview");
await mkdir(join(outDir, "tmp"), { recursive: true });
const executablePath = [
  process.env.BROWSER_PATH,
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean).find((item) => existsSync(item));
if (!executablePath) throw new Error("找不到浏览器");

const context = await chromium.launchPersistentContext(join(outDir, "brave-profile-shots"), {
  executablePath,
  headless: true,
  viewport: { width: 1440, height: 1000 },
  locale: "zh-CN",
  colorScheme: "light",
  env: { ...process.env, TEMP: join(outDir, "tmp"), TMP: join(outDir, "tmp") },
  args: ["--disable-crash-reporter", "--disable-breakpad", "--noerrdialogs"],
});
const page = context.pages()[0] || (await context.newPage());
await page.goto("http://localhost:3000/__demo", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.setItem("tink-demo-theme", "light"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector(".tk-editor-locked");
await page.waitForTimeout(500);
await page.screenshot({ path: join(outDir, "shot-home-light.png") });

// 登录弹窗
await page.click('[data-tink-auth-user] [data-tk-action="open-login"]');
await page.waitForSelector(".tk-modal.is-open");
await page.waitForTimeout(350);
await page.screenshot({ path: join(outDir, "shot-login-modal.png") });
await page.waitForTimeout(200);
await page.keyboard.press("Escape");
await page.waitForSelector(".tk-modal", { state: "hidden" });

// 评论区
await page.locator("[data-tink-comments]").scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, 120));
await page.waitForTimeout(500);
await page.screenshot({ path: join(outDir, "shot-comments-light.png") });

// 深色首页
await page.click("#themeToggle");
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(450);
await page.screenshot({ path: join(outDir, "shot-home-dark.png") });

// 深色评论区
await page.locator("[data-tink-comments]").scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, 120));
await page.waitForTimeout(450);
await page.screenshot({ path: join(outDir, "shot-comments-dark.png") });

// 手机端
await page.evaluate(() => window.scrollTo(0, 0));
await page.setViewportSize({ width: 390, height: 844 });
await page.click("#themeToggle");
await page.waitForTimeout(450);
await page.screenshot({ path: join(outDir, "shot-mobile-light.png") });

await context.close();
console.log("预览截图已生成到 .preview/shot-*.png");
