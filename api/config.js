import { getApiBaseUrl } from "../lib/origins.js";
import { getGithubConfig } from "../lib/github.js";
import { getBlogsclubConfig } from "../lib/blogsclub.js";
import { getMicrosoftConfig } from "../lib/microsoft.js";
import { applyCors, finishPreflight, sendJson } from "../lib/http.js";
import { getCapcatConfig } from "../lib/capcat.js";
import { getAiConfig } from "../lib/ai.js";

// 给前端（包括 Hugo 博客页面）读取的公开配置，不含任何密钥
export default function handler(req, res) {
  applyCors(req, res);
  if (finishPreflight(req, res)) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET, OPTIONS");
    sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
    return;
  }

  const capcat = getCapcatConfig();
  const ai = getAiConfig();
  const github = getGithubConfig();
  const blogsclub = getBlogsclubConfig();
  const microsoft = getMicrosoftConfig();
  sendJson(res, 200, {
    ok: true,
    authBase: `${getApiBaseUrl()}/api/auth`,
    // 登录/注册用图形题站点，评论用只点一下的站点；两把 site key 都是公开值
    capcatAuthSiteKey: capcat.auth.siteKey,
    capcatAuthEndpoint: capcat.auth.endpoint,
    capcatCommentSiteKey: capcat.comment.siteKey,
    capcatCommentEndpoint: capcat.comment.endpoint,
    // 只有本地开发服务器会返回 true，前端据此显示模拟组件
    capcatMock: capcat.mock,
    aiEnabled: ai.enabled,
    githubEnabled: github.enabled,
    blogsclubEnabled: blogsclub.enabled,
    microsoftEnabled: microsoft.enabled,
  });
}
