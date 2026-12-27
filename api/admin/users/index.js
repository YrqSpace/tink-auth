import { isAdminUser, likePattern, parsePagination, requireAdmin } from "../../../lib/admin.js";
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
    const context = await requireAdmin(req);

    const { page, pageSize, offset } = parsePagination(req.query);
    const search = String(req.query?.search || "").trim().slice(0, 120);
    const pattern = likePattern(search);

    const where = `WHERE ($1 = '' OR u.name ILIKE $2 OR u.email ILIKE $2 OR u.id ILIKE $2)`;
    const countResult = await pool.query(`SELECT count(*)::int AS total FROM "user" u ${where}`, [search, pattern]);
    const total = Number(countResult.rows[0]?.total || 0);

    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.image, u.role, u.banned, u.ban_reason, u."createdAt",
              (SELECT count(*)::int FROM comments c WHERE c.user_id = u.id) AS comment_count
         FROM "user" u
         ${where}
        ORDER BY (u.id LIKE 'waline-u-%') ASC, u."createdAt" DESC, u.id ASC
        LIMIT $3 OFFSET $4`,
      [search, pattern, pageSize, offset],
    );

    const items = rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      image: row.image || null,
      role: isAdminUser(row) ? "admin" : "user",
      banned: Boolean(row.banned),
      banReason: row.ban_reason || null,
      createdAt: new Date(row.createdAt).toISOString(),
      commentCount: Number(row.comment_count || 0),
      legacy: String(row.id).startsWith("waline-u-"),
      isSelf: row.id === context.user.id,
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
