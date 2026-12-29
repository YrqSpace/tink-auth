import { getApiBaseUrl } from "../lib/origins.js";
import { getGithubConfig } from "../lib/github.js";
import { applyCors, finishPreflight, sendJson } from "../lib/http.js";
import { getTurnstileConfig } from "../lib/turnstile.js";

// 给前端（包括 Hugo 博客页面）读取的公开配置，不含任何密钥
export default function handler(req, res) {
  applyCors(req, res);
  if (finishPreflight(req, res)) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET, OPTIONS");
    sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
    return;
  }

  const turnstile = getTurnstileConfig();
  const github = getGithubConfig();
  sendJson(res, 200, {
    ok: true,
    authBase: `${getApiBaseUrl()}/api/auth`,
    turnstileSiteKey: turnstile.siteKey,
    // 只有本地开发服务器会返回 true，前端据此跳过 Cloudflare 脚本
    turnstileMock: turnstile.mock,
    githubEnabled: github.enabled,
  });
}
