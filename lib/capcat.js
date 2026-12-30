// Capcat 托管人机验证：登录/注册用「图形题」站点，评论用「点击」站点。
// 两套站点各自有 site key（公开）和 secret（只能放服务端）。
// 本地开发用 CAPCAT_MOCK=1 模拟，不联网。

import { isProduction } from "./origins.js";

const DEFAULT_API_BASE = "https://api.capcat.ai";
const MOCK_TOKEN = "local-dev-token";
const MOCK_SITE_KEY = "local-dev-capcat-site-key";
const MOCK_SECRET = "local-dev-capcat-secret";

function trimSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function buildSite(siteKey, secret, apiBase) {
  const key = String(siteKey || "").trim();
  const sec = String(secret || "").trim();
  const base = trimSlash(apiBase);
  return {
    siteKey: key,
    secret: sec,
    endpoint: key ? `${base}/${encodeURIComponent(key)}/` : "",
    verifyUrl: key ? `${base}/${encodeURIComponent(key)}/siteverify` : "",
  };
}

export function getCapcatConfig() {
  const production = isProduction();
  const mock = !production && process.env.CAPCAT_MOCK === "1";
  const apiBase =
    process.env.CAPCAT_API_BASE || (mock ? `http://127.0.0.1:${process.env.PORT || 3000}/__dev/capcat` : DEFAULT_API_BASE);

  const auth = buildSite(
    process.env.CAPCAT_AUTH_SITE_KEY || (mock ? MOCK_SITE_KEY : ""),
    process.env.CAPCAT_AUTH_SECRET || (mock ? MOCK_SECRET : ""),
    apiBase,
  );
  const comment = buildSite(
    process.env.CAPCAT_COMMENT_SITE_KEY || (mock ? MOCK_SITE_KEY : ""),
    process.env.CAPCAT_COMMENT_SECRET || (mock ? MOCK_SECRET : ""),
    apiBase,
  );

  // Better Auth 的 Google reCAPTCHA 校验处理器固定会往这个地址 POST；本地 mock 时指向 dev-server。
  const authVerifyUrl = mock ? `${trimSlash(apiBase)}/siteverify` : auth.verifyUrl;

  return { production, mock, apiBase, auth, comment, authVerifyUrl };
}

/**
 * 服务端校验 Capcat token（评论风控等使用）。
 * @param {"auth"|"comment"} site
 * @returns {Promise<{ok: boolean, code?: string}>}
 */
export async function verifyCapcatToken(site, token) {
  const config = getCapcatConfig();
  const target = site === "auth" ? config.auth : config.comment;
  if (!target || !target.secret || !target.siteKey) return { ok: false, code: "CAPTCHA_UNAVAILABLE" };
  if (!token || typeof token !== "string" || token.length > 4096) {
    return { ok: false, code: "CAPTCHA_REQUIRED" };
  }

  if (config.mock) {
    return token === MOCK_TOKEN ? { ok: true } : { ok: false, code: "CAPTCHA_FAILED" };
  }
  if (!target.verifyUrl) return { ok: false, code: "CAPTCHA_UNAVAILABLE" };

  try {
    const response = await fetch(target.verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: target.secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data && data.success === true) return { ok: true };
    if (response.status === 429) return { ok: false, code: "CAPTCHA_UNAVAILABLE" };
    return { ok: false, code: "CAPTCHA_FAILED" };
  } catch (error) {
    console.error("[capcat] verify failed:", error?.message || error);
    return { ok: false, code: "CAPTCHA_UNAVAILABLE" };
  }
}
