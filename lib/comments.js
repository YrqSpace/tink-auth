import { createHmac, randomUUID } from "node:crypto";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth.js";
import { pool } from "./db.js";
import { ApiError, getClientIp } from "./http.js";
import { assessCommentRisk } from "./risk.js";
import { verifyCapcatToken } from "./capcat.js";
import { AI_USER_ID } from "./ai.js";

export const COMMENT_LIMITS = {
  maxLength: 2000,
  maxPageLength: 300,
  maxListLimit: 200,
};

export async function getSession(req) {
  try {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session?.user?.id) return null;
    const { rows } = await pool.query('SELECT banned FROM "user" WHERE id = $1', [session.user.id]);
    if (rows[0]?.banned) return null;
    return session;
  } catch (error) {
    console.error("[auth] getSession failed:", error?.message || error);
    return null;
  }
}

export function normalizePage(input) {
  if (typeof input !== "string") {
    throw new ApiError(400, "INVALID_PAGE", "缺少页面地址");
  }
  let page = input.trim();
  if (!page) throw new ApiError(400, "INVALID_PAGE", "缺少页面地址");
  page = page.split(/[?#]/)[0];
  if (!page.startsWith("/")) page = `/${page}`;
  page = page.replace(/\/{2,}/g, "/");
  if (page.length > 1) page = page.replace(/\/+$/, "");
  if (page.length > COMMENT_LIMITS.maxPageLength) {
    throw new ApiError(400, "INVALID_PAGE", "页面地址过长");
  }
  return page || "/";
}

export function normalizeCommentContent(input) {
  if (typeof input !== "string") {
    throw new ApiError(400, "EMPTY_COMMENT", "评论内容不能为空");
  }
  let content = input.replace(/\r\n?/g, "\n");
  // 去掉除换行、制表符以外的控制字符
  content = content.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  content = content.replace(/\n{3,}/g, "\n\n").trim();
  const length = Array.from(content).length;
  if (length === 0) throw new ApiError(400, "EMPTY_COMMENT", "评论内容不能为空");
  if (length > COMMENT_LIMITS.maxLength) {
    throw new ApiError(400, "COMMENT_TOO_LONG", `评论最多 ${COMMENT_LIMITS.maxLength} 个字`);
  }
  return content;
}

export function mapRow(row, viewerId) {
  return {
    id: row.id,
    page: row.page,
    parentId: row.parent_id,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    author: {
      id: row.user_id,
      name: row.author_name,
      image: row.author_image || null,
    },
    isAi: row.user_id === AI_USER_ID,
    isOwn: Boolean(viewerId && viewerId === row.user_id),
  };
}

export async function listComments({ page, viewerId = null, limit = COMMENT_LIMITS.maxListLimit }) {
  const normalizedPage = normalizePage(page);
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), COMMENT_LIMITS.maxListLimit);
  const { rows } = await pool.query(
    `SELECT c.id, c.page, c.parent_id, c.content, c.created_at, c.updated_at, c.user_id,
            u.name AS author_name, u.image AS author_image
       FROM comments c
       JOIN "user" u ON u.id = c.user_id
      WHERE c.page = $1
      ORDER BY c.created_at ASC, c.id ASC
      LIMIT $2`,
    [normalizedPage, safeLimit],
  );
  return rows.map((row) => mapRow(row, viewerId));
}

function hashIp(ip) {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    "tink-auth-local-dev-secret-0123456789abcdef";
  return createHmac("sha256", secret).update(ip || "unknown").digest("hex");
}

function headerValue(value) {
  if (Array.isArray(value)) return value[0] || "";
  return typeof value === "string" ? value : "";
}

/**
 * 发表评论。返回 { comment, captchaVerified }。
 * 风控命中且没有带 token 时抛出 403 CAPTCHA_REQUIRED，前端弹人机验证后带 token 重试。
 */
export async function createComment({ req, session }) {
  if (!session || !session.user) {
    throw new ApiError(401, "UNAUTHORIZED", "请先登录后再发表评论");
  }
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const page = normalizePage(body.page);
  const content = normalizeCommentContent(body.content);
  let parentId = null;

  if (body.parentId !== undefined && body.parentId !== null && body.parentId !== "") {
    if (typeof body.parentId !== "string" || body.parentId.length > 64) {
      throw new ApiError(400, "INVALID_PARENT", "回复的评论不存在");
    }
    const parent = await pool.query(
      "SELECT id, page, parent_id FROM comments WHERE id = $1",
      [body.parentId],
    );
    if (parent.rows.length === 0 || parent.rows[0].page !== page) {
      throw new ApiError(400, "INVALID_PARENT", "回复的评论不存在");
    }
    if (parent.rows[0].parent_id) {
      throw new ApiError(400, "REPLY_DEPTH", "只能回复主楼评论");
    }
    parentId = parent.rows[0].id;
  }

  const ip = getClientIp(req);
  const ipHash = hashIp(ip);

  const statsResult = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 minute')::int AS user_1m,
       COUNT(*) FILTER (WHERE user_id = $1 AND created_at > NOW() - INTERVAL '10 minutes')::int AS user_10m,
       COUNT(*) FILTER (WHERE ip_hash = $2 AND created_at > NOW() - INTERVAL '10 minutes')::int AS ip_10m,
       COUNT(*) FILTER (WHERE user_id = $1 AND created_at > NOW() - INTERVAL '10 minutes' AND lower(content) = lower($3))::int AS dup_10m
    FROM comments
    WHERE created_at > NOW() - INTERVAL '10 minutes' AND (user_id = $1 OR ip_hash = $2)`,
    [session.user.id, ipHash, content],
  );
  const stats = statsResult.rows[0] || {};

  const createdAt = new Date(session.user.createdAt).getTime();
  const accountAgeMs = Number.isFinite(createdAt) ? Date.now() - createdAt : null;

  const risk = assessCommentRisk({
    content,
    accountAgeMs,
    userCount1m: stats.user_1m,
    userCount10m: stats.user_10m,
    ipCount10m: stats.ip_10m,
    duplicateCount10m: stats.dup_10m,
  });

  // 每次发表评论都要先点一下 Capcat（普通站点只做点击验证，不出图形题）。
  const token = headerValue(req.headers["x-captcha-response"]).trim();
  if (!token) {
    throw new ApiError(403, "CAPTCHA_REQUIRED", "发送评论前请先完成上方的人机验证");
  }
  const verification = await verifyCapcatToken("comment", token);
  if (!verification.ok) {
    if (verification.code === "CAPTCHA_UNAVAILABLE") {
      throw new ApiError(503, "CAPTCHA_UNAVAILABLE", "人机验证服务暂时不可用，请稍后再试");
    }
    throw new ApiError(403, "CAPTCHA_FAILED", "人机验证失败，请再试一次");
  }
  const captchaVerified = true;

  const id = randomUUID();
  const { rows } = await pool.query(
    `INSERT INTO comments (id, page, user_id, parent_id, content, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, page, parent_id, content, created_at, updated_at, user_id`,
    [id, page, session.user.id, parentId, content, ipHash],
  );
  const row = rows[0];
  row.author_name = session.user.name;
  row.author_image = session.user.image || null;

  return {
    comment: mapRow(row, session.user.id),
    captchaVerified,
    riskReasons: risk.reasons,
  };
}

export async function deleteComment({ session, id }) {
  if (!session || !session.user) {
    throw new ApiError(401, "UNAUTHORIZED", "请先登录");
  }
  if (typeof id !== "string" || !id || id.length > 64) {
    throw new ApiError(400, "INVALID_ID", "评论不存在");
  }
  const { rows } = await pool.query("SELECT id, user_id FROM comments WHERE id = $1", [id]);
  if (rows.length === 0) throw new ApiError(404, "COMMENT_NOT_FOUND", "评论不存在或已被删除");
  if (rows[0].user_id !== session.user.id) {
    throw new ApiError(403, "NOT_COMMENT_OWNER", "只能删除自己的评论");
  }
  await pool.query("DELETE FROM comments WHERE id = $1", [id]);
  return { ok: true, id };
}
