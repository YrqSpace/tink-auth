// 头像 / 昵称接口自检：需要先 npm run dev（本地 PGlite + 模拟 Turnstile）。
// 用法：npm run test:profile
import pg from "pg";

const base = (process.env.API_BASE || "http://localhost:3000").replace(/\/+$/, "");
const pgPort = Number(process.env.DEV_PG_PORT || 54329);
const stamp = Date.now();
const password = "testpass123";
const captcha = { "x-captcha-response": "local-dev-token" };
let passed = 0;
function ok(condition, message) {
  if (!condition) throw new Error("断言失败：" + message);
  passed++;
  console.log("  ok  " + message);
}
function jar() {
  return new Map();
}
function saveCookies(response, cookies) {
  for (const raw of response.headers.getSetCookie?.() || []) {
    const [pair, ...attrs] = raw.split(";");
    const i = pair.indexOf("=");
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (attrs.some((a) => /^\s*max-age=0\s*$/i.test(a)) || !value) cookies.delete(name);
    else cookies.set(name, value);
  }
}
async function req(path, { method = "GET", body, headers = {}, cookies } = {}) {
  const h = { ...headers };
  if (cookies?.size) h.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  let payload;
  if (body !== undefined) {
    payload = JSON.stringify(body);
    if (!h["Content-Type"]) h["Content-Type"] = "application/json";
  }
  const response = await fetch(base + path, { method, headers: h, body: payload });
  if (cookies) saveCookies(response, cookies);
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data };
}
async function signup(name, email) {
  const cookies = jar();
  const r = await req("/api/auth/sign-up/email", { method: "POST", cookies, headers: { Origin: base, ...captcha }, body: { name, email, password } });
  ok(r.status === 200 && r.data.user?.email === email, `注册 ${email}`);
  return { cookies, user: r.data.user };
}

let db;
try {
  const admin = await signup("头像测试管理员", `avatar-admin-${stamp}@example.com`);
  const user = await signup("头像测试用户", `avatar-user-${stamp}@example.com`);
  db = new pg.Pool({ connectionString: `postgresql://postgres@127.0.0.1:${pgPort}/postgres`, max: 1 });
  await db.query(`UPDATE "user" SET role = 'admin' WHERE id = $1`, [admin.user.id]);

  console.log("\n[用户自己修改头像和昵称]");
  let r = await req("/api/profile", { cookies: user.cookies });
  ok(r.status === 200 && r.data.user.name === "头像测试用户" && r.data.user.image === null, "GET /api/profile 返回当前用户");
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { name: "  新昵称  ", image: "https://example.com/avatar.png" } });
  ok(r.status === 200 && r.data.user.name === "新昵称" && r.data.user.image === "https://example.com/avatar.png", "用户可修改昵称和 https 头像");
  r = await req("/api/auth/get-session", { cookies: user.cookies });
  ok(r.data?.user?.name === "新昵称" && r.data?.user?.image === "https://example.com/avatar.png", "Better Auth 会话读到新昵称和头像");
  const dataUrl = "data:image/webp;base64,UklGRhIAAABXRUJQ";
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { image: dataUrl } });
  ok(r.status === 200 && r.data.user.image === dataUrl, "用户可设置上传压缩后的 data:image 头像");
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { image: null } });
  ok(r.status === 200 && r.data.user.image === null, "用户可移除头像");
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { image: "javascript:alert(1)" } });
  ok(r.status === 400 && r.data.code === "INVALID_AVATAR", "拒绝 javascript: 头像地址");
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { name: "  " } });
  ok(r.status === 400 && r.data.code === "INVALID_NAME", "拒绝空昵称");
  r = await req("/api/profile", { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: {} });
  ok(r.status === 400 && r.data.code === "NO_CHANGES", "空 PATCH 被拒绝");
  r = await req("/api/profile", { method: "PATCH", headers: { Origin: base }, body: { name: "未登录" } });
  ok(r.status === 401, "未登录不能修改资料");

  console.log("\n[管理员修改任意用户资料]");
  r = await req(`/api/admin/users/${user.user.id}`, { method: "PATCH", cookies: admin.cookies, headers: { Origin: base }, body: { name: "管理员改的昵称", image: "data:image/png;base64,iVBORw0KGgo=" } });
  ok(r.status === 200 && r.data.user.name === "管理员改的昵称" && r.data.user.image.startsWith("data:image/png;base64,"), "管理员可改用户昵称和 data URL 头像");
  r = await req("/api/profile", { cookies: user.cookies });
  ok(r.data.user?.name === "管理员改的昵称" && r.data.user.image.startsWith("data:image/png;base64,"), "用户自己读取到管理员改后的资料");
  r = await req(`/api/admin/users/${user.user.id}`, { method: "PATCH", cookies: admin.cookies, headers: { Origin: base }, body: { image: "http://insecure.example/a.png" } });
  ok(r.status === 400 && r.data.code === "INVALID_AVATAR", "管理员设置 http 头像也被拒绝");
  r = await req(`/api/admin/users/${user.user.id}`, { method: "PATCH", cookies: user.cookies, headers: { Origin: base }, body: { name: "越权改名" } });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "普通用户不能调用管理员改资料接口");

  const preflight = await fetch(`${base}/api/profile`, {
    method: "OPTIONS",
    headers: { Origin: "https://tink.kz.ci", "Access-Control-Request-Method": "PATCH", "Access-Control-Request-Headers": "content-type" },
  });
  ok(preflight.status === 204 && /PATCH/i.test(preflight.headers.get("access-control-allow-methods") || ""), "个人资料接口 CORS 预检允许 PATCH");

  console.log(`\n全部通过：${passed} 项头像 / 昵称检查`);
} catch (error) {
  console.error("\n头像 / 昵称检查失败：", error.message);
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
}
