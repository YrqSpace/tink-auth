import { isAdminUser, requireAdmin } from "../../../lib/admin.js";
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

function userId(req) {
  let id = req.query?.id;
  if (Array.isArray(id)) id = id[0];
  if (!id) {
    const pathname = new URL(req.url, "http://localhost").pathname;
    id = decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "");
  }
  if (typeof id !== "string" || !id || id.length > 120) {
    throw new ApiError(400, "INVALID_ID", "用户 ID 不正确");
  }
  return id;
}

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    assertAllowedOrigin(req);
    const context = await requireAdmin(req);

    if (req.method !== "PATCH") {
      res.setHeader("Allow", "PATCH, OPTIONS");
      sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
      return;
    }

    const id = userId(req);
    req.body = await readJsonBody(req);
    const banned = req.body?.banned;
    if (typeof banned !== "boolean") {
      throw new ApiError(400, "INVALID_BAN_STATE", "缺少 banned 参数");
    }
    const reason = banned ? String(req.body?.banReason || "").trim().slice(0, 200) || null : null;

    const found = await pool.query('SELECT id, name, email, role, banned FROM "user" WHERE id = $1', [id]);
    if (found.rows.length === 0) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");
    const target = found.rows[0];

    if (banned) {
      if (target.id === context.user.id) throw new ApiError(400, "CANNOT_BAN_SELF", "不能封禁当前登录的管理员账号");
      if (isAdminUser(target)) throw new ApiError(400, "CANNOT_BAN_ADMIN", "不能封禁管理员账号");
    }

    const updated = await pool.query(
      'UPDATE "user" SET banned = $2, ban_reason = $3 WHERE id = $1 RETURNING id, banned, ban_reason',
      [id, banned, reason],
    );
    if (banned) {
      // 立刻踢掉这个用户的全部登录会话
      await pool.query('DELETE FROM "session" WHERE "userId" = $1', [id]);
    }

    sendJson(res, 200, {
      ok: true,
      user: {
        id: updated.rows[0].id,
        name: target.name,
        banned: Boolean(updated.rows[0].banned),
        banReason: updated.rows[0].ban_reason || null,
      },
    });
  } catch (error) {
    handleError(res, error);
  }
}
