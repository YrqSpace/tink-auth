// 评论 AI 自动回复：POST /api/ai/comment-reply
// 评论发表成功后由前端调用，需要登录且只能由评论作者本人触发；每条人类评论只回复一次。

import {
  ApiError,
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  handleError,
  readJsonBody,
  sendJson,
} from "../../lib/http.js";
import { getSession } from "../../lib/comments.js";
import { checkAiRateLimit } from "../../lib/ai.js";
import { generateCommentReply } from "../../lib/ai-replies.js";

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
    req.body = await readJsonBody(req);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const session = await getSession(req);
    if (!session?.user?.id) throw new ApiError(401, "UNAUTHORIZED", "请先登录");

    if (!checkAiRateLimit(`reply:${session.user.id}`, { limit: 10, windowMs: 60000 })) {
      throw new ApiError(429, "AI_RATE_LIMITED", "触发 AI 回复太频繁了，稍后再试");
    }

    const result = await generateCommentReply({
      commentId: body.commentId,
      session,
      pageTitle: typeof body.pageTitle === "string" ? body.pageTitle.trim().slice(0, 200) : "",
      pageContext: typeof body.pageContext === "string" ? body.pageContext.slice(0, 2500) : "",
    });
    sendJson(res, 200, { ok: true, comment: result.comment, existed: result.existed });
  } catch (error) {
    handleError(res, error);
  }
}
