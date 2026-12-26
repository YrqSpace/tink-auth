// Cloudflare Turnstile 配置与校验
// 开发环境（dev-server）会用 TURNSTILE_VERIFY_URL 指到本地 mock，
// 生产环境固定走 Cloudflare 官方 siteverify。

import { isProduction } from "./origins.js";

const TEST_SITE_KEY = "1x00000000000000000000AA";
const TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";
const OFFICIAL_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function getTurnstileConfig() {
  const production = isProduction();
  const mock = !production && process.env.TURNSTILE_MOCK === "1";
  const siteKey = process.env.TURNSTILE_SITE_KEY || (mock ? TEST_SITE_KEY : "");
  const secretKey = process.env.TURNSTILE_SECRET_KEY || (mock ? TEST_SECRET_KEY : "");
  const verifyUrl =
    !production && process.env.TURNSTILE_VERIFY_URL
      ? process.env.TURNSTILE_VERIFY_URL
      : OFFICIAL_VERIFY_URL;
  return { production, mock, siteKey, secretKey, verifyUrl };
}

/**
 * 服务端校验 Turnstile token（评论风控用）。
 * @returns {Promise<{ok: boolean, code?: string}>}
 */
export async function verifyTurnstileToken(token, remoteIp) {
  const { secretKey, verifyUrl } = getTurnstileConfig();
  if (!secretKey) return { ok: false, code: "CAPTCHA_UNAVAILABLE" };
  if (!token || typeof token !== "string" || token.length > 2048) {
    return { ok: false, code: "CAPTCHA_REQUIRED" };
  }

  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  try {
    const response = await fetch(verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json();
    if (data && data.success === true) return { ok: true };
    return { ok: false, code: "CAPTCHA_FAILED" };
  } catch (error) {
    console.error("[turnstile] verify failed:", error?.message || error);
    return { ok: false, code: "CAPTCHA_UNAVAILABLE" };
  }
}
