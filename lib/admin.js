import { fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth.js";
import { pool } from "./db.js";
import { ApiError } from "./http.js";

function adminEmails() {
  return new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminUser(user) {
  if (!user) return false;
  return user.role === "admin" || adminEmails().has(String(user.email || "").trim().toLowerCase());
}

/**
 * 读取当前统一账号会话对应的最新用户记录。
 * 返回 { session, user, isAdmin, banned }，未登录时三者均为空/false。
 */
export async function resolveAdmin(req) {
  let session = null;
  try {
    session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  } catch (error) {
    console.error("[admin] getSession failed:", error?.message || error);
  }
  if (!session?.user?.id) return { session: null, user: null, isAdmin: false, banned: false };

  const { rows } = await pool.query(
    'SELECT id, name, email, image, role, banned, ban_reason, "createdAt" FROM "user" WHERE id = $1',
    [session.user.id],
  );
  const user = rows[0];
  if (!user) return { session: null, user: null, isAdmin: false, banned: false };
  return {
    session,
    user,
    isAdmin: !user.banned && isAdminUser(user),
    banned: Boolean(user.banned),
  };
}

export async function requireAdmin(req) {
  const context = await resolveAdmin(req);
  if (!context.session) throw new ApiError(401, "UNAUTHORIZED", "请先登录统一账号");
  if (context.banned) throw new ApiError(403, "ACCOUNT_BANNED", "该账号已被封禁");
  if (!context.isAdmin) throw new ApiError(403, "FORBIDDEN", "当前账号不是管理员");
  return context;
}

export function parsePagination(query) {
  const rawPage = Number.parseInt(String(query?.page ?? "1"), 10);
  const rawSize = Number.parseInt(String(query?.pageSize ?? "20"), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isFinite(rawSize) ? Math.min(Math.max(rawSize, 1), 50) : 20;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function likePattern(search) {
  return `%${String(search || "").trim()}%`;
}
