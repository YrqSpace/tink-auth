import { toNodeHandler } from "better-auth/node";
import { auth } from "../../lib/auth.js";
import { applyCors, finishPreflight } from "../../lib/http.js";

const handler = toNodeHandler(auth);

// Better Auth 的全部接口都挂在 /api/auth/* 下（注册、登录、登出、get-session 等）
// Better Auth 自己不会加 CORS 响应头，这里统一补上，博客在 tink.kz.ci、
// 账号接口在 api.tink.kz.ci 时才能带着 cookie 跨子域调用。
export default async function authRoute(req, res) {
  applyCors(req, res);
  if (finishPreflight(req, res)) return;
  return handler(req, res);
}
