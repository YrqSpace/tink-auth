import { requireAdmin } from "../../../lib/admin.js";
import { normalizeCommentContent } from "../../../lib/comments.js";
import { pool } from "../../../lib/db.js";
import {
  ApiError,
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  handleError,
  readJsonBody,
  sendJson,
} from "../../../lib/http.js";

function commentId(req) {
  let id = req.query?.id;
  if (Array.isArray(id)) id = id[0];
  if (!id) {
    const pathname = new URL(req.url, "http://localhost").pathname;
    id = decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "");
  }
  if (typeof id !== "string" || !id || id.length > 64) {
    throw new ApiError(400, "INVALID_ID", "评论 ID 不正确");
  }
  return id;
}

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    assertAllowedOrigin(req);
    await requireAdmin(req);

    const id = commentId(req);

    if (req.method === "PATCH") {
      req.body = await readJsonBody(req);
      const content = normalizeCommentContent(req.body?.content);
      const { rows } = await pool.query(
        `UPDATE comments SET content = $2, updated_at = NOW()
          WHERE id = $1
          RETURNING id, content, updated_at`,
        [id, content],
      );
      if (rows.length === 0) throw new ApiError(404, "COMMENT_NOT_FOUND", "评论不存在或已被删除");
      sendJson(res, 200, {
        ok: true,
        comment: {
          id: rows[0].id,
          content: rows[0].content,
          updatedAt: new Date(rows[0].updated_at).toISOString(),
        },
      });
      return;
    }

    if (req.method === "DELETE") {
      const existing = await pool.query(
        `SELECT c.id, c.parent_id,
                (SELECT count(*)::int FROM comments r WHERE r.parent_id = c.id) AS reply_count
           FROM comments c WHERE c.id = $1`,
        [id],
      );
      if (existing.rows.length === 0) throw new ApiError(404, "COMMENT_NOT_FOUND", "评论不存在或已被删除");
      await pool.query("DELETE FROM comments WHERE id = $1", [id]);
      sendJson(res, 200, {
        ok: true,
        id,
        parentId: existing.rows[0].parent_id,
        deletedReplies: Number(existing.rows[0].reply_count || 0),
      });
      return;
    }

    res.setHeader("Allow", "PATCH, DELETE, OPTIONS");
    sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
  } catch (error) {
    handleError(res, error);
  }
}
