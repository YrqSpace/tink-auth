import { getSession } from "../lib/comments.js";
import { pool } from "../lib/db.js";
import {
  ApiError,
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  handleError,
  readJsonBody,
  sendJson,
} from "../lib/http.js";
import { normalizeAvatarImage, normalizeDisplayName } from "../lib/profile.js";

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    assertAllowedOrigin(req);

    const session = await getSession(req);
    if (!session?.user?.id) throw new ApiError(401, "UNAUTHORIZED", "请先登录统一账号");

    if (req.method === "GET") {
      const { rows } = await pool.query('SELECT id, name, email, image FROM "user" WHERE id = $1', [session.user.id]);
      if (!rows[0]) throw new ApiError(401, "UNAUTHORIZED", "账号不存在");
      sendJson(res, 200, { ok: true, user: rows[0] });
      return;
    }

    if (req.method === "PATCH") {
      req.body = await readJsonBody(req, { limit: 512 * 1024 });
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const hasName = Object.prototype.hasOwnProperty.call(body, "name");
      const hasImage = Object.prototype.hasOwnProperty.call(body, "image");
      if (!hasName && !hasImage) throw new ApiError(400, "NO_CHANGES", "没有需要修改的内容");

      const current = await pool.query('SELECT id, name, email, image FROM "user" WHERE id = $1', [session.user.id]);
      if (!current.rows[0]) throw new ApiError(401, "UNAUTHORIZED", "账号不存在");
      const row = current.rows[0];
      const nextName = hasName ? normalizeDisplayName(body.name) : row.name;
      const nextImage = hasImage ? normalizeAvatarImage(body.image) : row.image;

      const updated = await pool.query(
        'UPDATE "user" SET name = $2, image = $3, "updatedAt" = NOW() WHERE id = $1 RETURNING id, name, email, image',
        [session.user.id, nextName, nextImage],
      );
      sendJson(res, 200, { ok: true, user: updated.rows[0] });
      return;
    }

    res.setHeader("Allow", "GET, PATCH, OPTIONS");
    sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
  } catch (error) {
    handleError(res, error);
  }
}
