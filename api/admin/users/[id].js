import { isAdminUser, requireAdmin } from "../../../lib/admin.js";
import { pool } from "../../../lib/db.js";
import { normalizeAvatarImage, normalizeDisplayName } from "../../../lib/profile.js";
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
    req.body = await readJsonBody(req, { limit: 512 * 1024 });
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const hasBan = Object.prototype.hasOwnProperty.call(body, "banned");
    const hasName = Object.prototype.hasOwnProperty.call(body, "name");
    const hasImage = Object.prototype.hasOwnProperty.call(body, "image");
    if (!hasBan && !hasName && !hasImage) throw new ApiError(400, "NO_CHANGES", "没有需要修改的内容");
    if (hasBan && typeof body.banned !== "boolean") {
      throw new ApiError(400, "INVALID_BAN_STATE", "缺少 banned 参数");
    }

    const found = await pool.query(
      'SELECT id, name, email, image, role, banned, ban_reason FROM "user" WHERE id = $1',
      [id],
    );
    if (found.rows.length === 0) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");
    const target = found.rows[0];

    const nextBanned = hasBan ? body.banned : Boolean(target.banned);
    const nextReason = hasBan ? (nextBanned ? String(body.banReason || "").trim().slice(0, 200) || null : null) : target.ban_reason;
    const nextName = hasName ? normalizeDisplayName(body.name) : target.name;
    const nextImage = hasImage ? normalizeAvatarImage(body.image) : target.image;

    if (hasBan && nextBanned) {
      if (target.id === context.user.id) throw new ApiError(400, "CANNOT_BAN_SELF", "不能封禁当前登录的管理员账号");
      if (isAdminUser(target)) throw new ApiError(400, "CANNOT_BAN_ADMIN", "不能封禁管理员账号");
    }

    const updated = await pool.query(
      'UPDATE "user" SET name = $2, image = $3, banned = $4, ban_reason = $5 WHERE id = $1 RETURNING id, name, email, image, role, banned, ban_reason',
      [id, nextName, nextImage, nextBanned, nextReason],
    );
    if (hasBan && nextBanned) {
      // 立刻踢掉这个用户的全部登录会话
      await pool.query('DELETE FROM "session" WHERE "userId" = $1', [id]);
    }

    const row = updated.rows[0];
    sendJson(res, 200, {
      ok: true,
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        image: row.image || null,
        role: isAdminUser(row) ? "admin" : "user",
        banned: Boolean(row.banned),
        banReason: row.ban_reason || null,
      },
    });
  } catch (error) {
    handleError(res, error);
  }
}
