import { likePattern, parsePagination, requireAdmin } from "../../../lib/admin.js";
import { pool } from "../../../lib/db.js";
import { applyCors, finishPreflight, handleError, sendJson } from "../../../lib/http.js";

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, OPTIONS");
      sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
      return;
    }
    await requireAdmin(req);

    const { page, pageSize, offset } = parsePagination(req.query);
    const search = String(req.query?.search || "").trim().slice(0, 120);
    const pattern = likePattern(search);

    const where = `WHERE ($1 = '' OR c.content ILIKE $2 OR u.name ILIKE $2 OR u.email ILIKE $2 OR c.page ILIKE $2 OR c.id ILIKE $2)`;
    const countResult = await pool.query(
      `SELECT count(*)::int AS total
         FROM comments c JOIN "user" u ON u.id = c.user_id
         ${where}`,
      [search, pattern],
    );
    const total = Number(countResult.rows[0]?.total || 0);

    const { rows } = await pool.query(
      `SELECT c.id, c.page, c.parent_id, c.content, c.created_at, c.updated_at, c.user_id,
              u.name AS author_name, u.email AS author_email, u.image AS author_image,
              u.role AS author_role, u.banned AS author_banned,
              (SELECT count(*)::int FROM comments r WHERE r.parent_id = c.id) AS reply_count
         FROM comments c JOIN "user" u ON u.id = c.user_id
         ${where}
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT $3 OFFSET $4`,
      [search, pattern, pageSize, offset],
    );

    const items = rows.map((row) => ({
      id: row.id,
      page: row.page,
      parentId: row.parent_id,
      content: row.content,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      replyCount: Number(row.reply_count || 0),
      author: {
        id: row.user_id,
        name: row.author_name,
        email: row.author_email,
        image: row.author_image || null,
        role: row.author_role || "user",
        banned: Boolean(row.author_banned),
      },
    }));

    sendJson(res, 200, {
      ok: true,
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (error) {
    handleError(res, error);
  }
}
