// 全站 AI 聊天助手：POST /api/ai/chat
// 前端发来最近的对话历史，服务端补充系统提示后调用 Cloudflare Workers AI。

import {
  ApiError,
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  getClientIp,
  handleError,
  readJsonBody,
  sendJson,
} from "../../lib/http.js";
import {
  buildChatMessages,
  callAi,
  checkAiRateLimit,
  getAiConfig,
} from "../../lib/ai.js";
import { normalizePage } from "../../lib/comments.js";

const MAX_HISTORY = 12;
const MAX_MESSAGE_CHARS = 2000;

function sanitizeHistory(input) {
  if (!Array.isArray(input)) throw new ApiError(400, "INVALID_MESSAGES", "消息格式不正确");
  const history = [];
  for (const item of input.slice(-MAX_HISTORY)) {
    if (!item || typeof item !== "object") continue;
    const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : "";
    if (!role) continue;
    const content = String(item.content ?? "").replace(/\r\n?/g, "\n").trim();
    if (!content) continue;
    history.push({ role, content: content.slice(0, MAX_MESSAGE_CHARS) });
  }
  // 对话必须以用户消息结尾
  while (history.length && history[history.length - 1].role !== "user") history.pop();
  if (!history.length) throw new ApiError(400, "EMPTY_MESSAGE", "请输入想问的内容");
  const totalChars = history.reduce((sum, item) => sum + item.content.length, 0);
  if (totalChars > 12000) throw new ApiError(413, "MESSAGE_TOO_LONG", "对话太长了，请刷新页面重新开始");
  return history;
}

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
      return;
    }
    assertAllowedOrigin(req);

    const config = getAiConfig();
    if (!config.enabled) {
      throw new ApiError(503, "AI_NOT_CONFIGURED", "AI 助手还没配置好");
    }
    const ip = getClientIp(req) || "unknown";
    if (!checkAiRateLimit(`chat:${ip}`, { limit: 20, windowMs: 60000 })) {
      throw new ApiError(429, "AI_RATE_LIMITED", "问得太快啦，稍等一会儿再试");
    }

    req.body = await readJsonBody(req);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const history = sanitizeHistory(body.messages);
    let page = "/";
    try {
      page = normalizePage(typeof body.page === "string" ? body.page : "/");
    } catch {
      page = "/";
    }
    const pageTitle = typeof body.pageTitle === "string" ? body.pageTitle.trim().slice(0, 200) : "";

    const messages = buildChatMessages(history, page, pageTitle);
    const reply = await callAi(messages, {
      maxTokens: 700,
      temperature: 0.7,
      mockReply: `（本地模拟）收到：${history[history.length - 1].content.slice(0, 60)}`,
    });
    sendJson(res, 200, { ok: true, reply });
  } catch (error) {
    if (error instanceof ApiError && error.code === "AI_UPSTREAM_ERROR") {
      sendJson(res, 200, { ok: false, code: error.code, message: error.message, detail: error.detail || "" });
      return;
    }
    handleError(res, error);
  }
}
