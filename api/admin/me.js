import { resolveAdmin } from "../../lib/admin.js";
import { pool } from "../../lib/db.js";
import { applyCors, finishPreflight, handleError, sendJson } from "../../lib/http.js";

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, OPTIONS");
      sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
      return;
    }

    const context = await resolveAdmin(req);
    if (!context.session) {
      sendJson(res, 401, { ok: false, code: "UNAUTHORIZED", message: "请先登录统一账号" });
      return;
    }
    if (context.banned) {
      sendJson(res, 403, {
        ok: false,
        code: "ACCOUNT_BANNED",
        message: context.user.ban_reason ? `账号已被封禁：${context.user.ban_reason}` : "账号已被封禁",
      });
      return;
    }
    if (!context.isAdmin) {
      sendJson(res, 200, {
        ok: true,
        isAdmin: false,
        user: { id: context.user.id, name: context.user.name, email: context.user.email },
      });
      return;
    }

    const { rows } = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM comments) AS comments,
         (SELECT count(*)::int FROM "user") AS users,
         (SELECT count(*)::int FROM "user" WHERE id NOT LIKE 'waline-u-%') AS registered_users,
         (SELECT count(*)::int FROM "user" WHERE id LIKE 'waline-u-%') AS legacy_users,
         (SELECT count(*)::int FROM "user" WHERE banned) AS banned_users`,
    );
    const stats = rows[0] || {};
    sendJson(res, 200, {
      ok: true,
      isAdmin: true,
      user: {
        id: context.user.id,
        name: context.user.name,
        email: context.user.email,
        image: context.user.image,
        role: "admin",
      },
      stats: {
        comments: Number(stats.comments || 0),
        users: Number(stats.users || 0),
        registeredUsers: Number(stats.registered_users || 0),
        legacyUsers: Number(stats.legacy_users || 0),
        bannedUsers: Number(stats.banned_users || 0),
      },
    });
  } catch (error) {
    handleError(res, error);
  }
}
