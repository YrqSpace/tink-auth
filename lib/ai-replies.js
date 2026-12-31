// 评论区 AI 自动回复：用内置 AI 账号写一条回复。
// 每条人类评论只生成一次；回复统一挂在主楼下（与评论区的两层结构一致），
// 用确定性的回复 ID 保证同一条评论不会重复生成。

import { pool } from "./db.js";
import { ApiError } from "./http.js";
import { mapRow } from "./comments.js";
import {
  AI_USER_EMAIL,
  AI_USER_ID,
  AI_USER_NAME,
  buildCommentReplyMessages,
  callAi,
  getAiConfig,
} from "./ai.js";

const AI_IP_HASH = "ai-assistant";

let schemaReady = null;

async function ensureAiStorage() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(
        `INSERT INTO "user" (id, name, email, "emailVerified", image, role, banned, "ban_reason")
         VALUES ($1, $2, $3, true, NULL, 'user', false, NULL)
         ON CONFLICT (id) DO NOTHING`,
        [AI_USER_ID, AI_USER_NAME, AI_USER_EMAIL],
      );
      // 旧实验版本按主楼做唯一索引，会挡住同一线程里其他评论的自动回复；清掉它。
      await pool.query("DROP INDEX IF EXISTS comments_ai_reply_once_idx");
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

async function findAiReply(replyId, viewerId) {
  const { rows } = await pool.query(
    `SELECT c.id, c.page, c.parent_id, c.content, c.created_at, c.updated_at, c.user_id,
            u.name AS author_name, u.image AS author_image
       FROM comments c
       JOIN "user" u ON u.id = c.user_id
      WHERE c.id = $1
      LIMIT 1`,
    [replyId],
  );
  return rows[0] ? mapRow(rows[0], viewerId) : null;
}

function sanitizeReply(text) {
  let reply = String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  reply = Array.from(reply).slice(0, 500).join("").trim();
  if (!reply) throw new ApiError(502, "AI_UPSTREAM_ERROR", "AI 没有返回有效回复，请稍后再试");
  return reply;
}

/**
 * 为一条用户评论生成（或取回已有的）AI 回复。
 * 只允许评论作者本人触发；同一主楼下 AI 只回复一次。
 */
export async function generateCommentReply({ commentId, session, pageTitle = "", pageContext = "" }) {
  if (!session?.user?.id) throw new ApiError(401, "UNAUTHORIZED", "请先登录");
  if (typeof commentId !== "string" || !commentId || commentId.length > 64) {
    throw new ApiError(400, "INVALID_COMMENT_ID", "评论不存在");
  }
  const config = getAiConfig();
  if (!config.enabled) throw new ApiError(503, "AI_NOT_CONFIGURED", "AI 服务还没配置好");

  await ensureAiStorage();

  const { rows: found } = await pool.query(
    `SELECT c.id, c.page, c.parent_id, c.content, c.user_id, c.created_at,
            u.name AS author_name
       FROM comments c
       JOIN "user" u ON u.id = c.user_id
      WHERE c.id = $1`,
    [commentId],
  );
  const comment = found[0];
  if (!comment) throw new ApiError(404, "COMMENT_NOT_FOUND", "评论不存在或已被删除");
  if (comment.user_id === AI_USER_ID) {
    throw new ApiError(400, "AI_COMMENT", "不能回复 AI 自己的评论");
  }
  if (comment.user_id !== session.user.id) {
    throw new ApiError(403, "NOT_COMMENT_OWNER", "只能为自己的评论触发 AI 回复");
  }

  const rootId = comment.parent_id || comment.id;
  const replyId = `ai-${comment.id}`;
  const existing = await findAiReply(replyId, session.user.id);
  if (existing) return { comment: existing, existed: true };

  const messages = buildCommentReplyMessages({
    author: comment.author_name || session.user.name,
    content: comment.content,
    page: comment.page,
    pageTitle,
    isReply: Boolean(comment.parent_id),
    pageContext,
  });

  const raw = await callAi(messages, {
    maxTokens: 240,
    temperature: 0.8,
    mockReply: "（本地模拟）谢谢你的评论，小鲸鱼看到啦。",
  });
  const content = sanitizeReply(raw);

  const inserted = await pool.query(
    `INSERT INTO comments (id, page, user_id, parent_id, content, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING
     RETURNING id, page, parent_id, content, created_at, updated_at, user_id`,
    [replyId, comment.page, AI_USER_ID, rootId, content, AI_IP_HASH],
  );

  if (inserted.rows.length > 0) {
    const row = inserted.rows[0];
    row.author_name = AI_USER_NAME;
    row.author_image = null;
    return { comment: mapRow(row, session.user.id), existed: false };
  }

  // 并发请求已经写入：返回已有回复。
  const raced = await findAiReply(replyId, session.user.id);
  if (raced) return { comment: raced, existed: true };
  throw new ApiError(500, "AI_REPLY_FAILED", "AI 回复保存失败，请稍后再试");
}
