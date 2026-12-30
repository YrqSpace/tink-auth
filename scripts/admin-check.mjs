// 管理后台接口集成自检：需要先 npm run dev（本地 PGlite + 模拟 Capcat）。
// 用法：npm run test:admin
import pg from "pg";

const base = (process.env.API_BASE || "http://localhost:3000").replace(/\/+$/, "");
const pgPort = Number(process.env.DEV_PG_PORT || 54329);
const stamp = Date.now();
const emailA = `admin-${stamp}@example.com`;
const emailB = `user-${stamp}@example.com`;
const password = "testpass123";
const captcha = { "x-captcha-response": "local-dev-token" };
const adminOrigin = { Origin: base };

let passed = 0;
function ok(condition, message) {
  if (!condition) throw new Error("断言失败：" + message);
  passed++;
  console.log("  ok  " + message);
}
function makeJar() {
  return new Map();
}
function updateJar(response, jar) {
  for (const raw of response.headers.getSetCookie?.() || []) {
    const [pair, ...attrs] = raw.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    const expired = attrs.some((attr) => /^\s*max-age=0\s*$/i.test(attr));
    if (expired || value === "") jar.delete(name);
    else jar.set(name, value);
  }
}
async function req(path, { method = "GET", body, headers = {}, jar } = {}) {
  const finalHeaders = { ...headers };
  if (jar && jar.size > 0) finalHeaders.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  let payload;
  if (body !== undefined) {
    if (typeof body === "string") payload = body;
    else {
      payload = JSON.stringify(body);
      if (!finalHeaders["Content-Type"]) finalHeaders["Content-Type"] = "application/json";
    }
  }
  const response = await fetch(base + path, { method, headers: finalHeaders, body: payload });
  if (jar) updateJar(response, jar);
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}
async function signup(jar, name, email) {
  const r = await req("/api/auth/sign-up/email", {
    method: "POST",
    jar,
    headers: { Origin: base, ...captcha },
    body: { name, email, password },
  });
  ok(r.status === 200 && r.data.user?.email === email, `注册账号 ${email}`);
  return r.data.user;
}

const jarAdmin = makeJar();
const jarUser = makeJar();
let db;
let adminUser;
let normalUser;

try {
  console.log("\n[权限：普通用户不能进后台]");
  adminUser = await signup(jarAdmin, "后台管理员测试", emailA);
  normalUser = await signup(jarUser, "普通用户测试", emailB);

  let r = await req("/api/admin/me", { jar: jarAdmin });
  ok(r.status === 200 && r.data.ok && r.data.isAdmin === false, "未提升角色前 me 返回 isAdmin=false");
  r = await req("/api/admin/comments", { jar: jarAdmin });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "普通用户读取评论管理返回 403 FORBIDDEN");
  r = await req("/api/admin/users", { jar: jarAdmin });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "普通用户读取用户管理返回 403 FORBIDDEN");
  r = await req("/api/admin/me");
  ok(r.status === 401 && r.data.code === "UNAUTHORIZED", "未登录访问后台返回 401");

  db = new pg.Pool({ connectionString: `postgresql://postgres@127.0.0.1:${pgPort}/postgres`, max: 1 });
  await db.query(`UPDATE "user" SET role = 'admin' WHERE id = $1`, [adminUser.id]);

  r = await req("/api/admin/me", { jar: jarAdmin });
  ok(r.status === 200 && r.data.isAdmin === true && r.data.user.role === "admin", "提升 role=admin 后 me 返回管理员身份");
  ok(r.data.stats.comments >= 22 && r.data.stats.legacyUsers >= 4, "me 返回统计：评论数 / 旧用户数");

  console.log("\n[评论管理：列表 / 搜索 / 分页 / 编辑 / 删除]");
  r = await req("/api/admin/comments?page=1&pageSize=5", { jar: jarAdmin });
  ok(r.status === 200 && r.data.items.length === 5 && r.data.total >= 22 && r.data.totalPages >= 5, "评论列表分页正常");
  r = await req("/api/admin/comments?search=waline-18", { jar: jarAdmin });
  ok(r.status === 200 && r.data.items.length === 1 && r.data.items[0].id === "waline-18", "按评论 ID 搜索命中");
  r = await req("/api/admin/comments?search=UpXuu", { jar: jarAdmin });
  ok(r.data.items.length >= 4 && r.data.items.every((x) => x.author.name === "UpXuu" || x.content.includes("UpXuu") || x.author.email.includes("upxuu")), "按作者搜索命中");

  // 普通用户 B 发主楼 + 回复，用于管理操作（不破坏迁移评论）
  const page = `/p/admin-check-${stamp}/`;
  r = await req("/api/comments", { method: "POST", jar: jarUser, headers: adminOrigin, body: { page, content: "管理员测试主楼 **原始内容**" } });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "发主楼不带验证 token 被拒绝");
  r = await req("/api/comments", { method: "POST", jar: jarUser, headers: { ...adminOrigin, ...captcha }, body: { page, content: "管理员测试主楼 **原始内容**" } });
  ok(r.status === 201, "新用户带验证码发主楼成功");
  const parent = r.data.comment;
  r = await req("/api/comments", { method: "POST", jar: jarUser, headers: adminOrigin, body: { page, content: "待级联删除的回复", parentId: parent.id } });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "回复不带验证 token 同样被拒绝");
  r = await req("/api/comments", { method: "POST", jar: jarUser, headers: { ...adminOrigin, ...captcha }, body: { page, content: "待级联删除的回复", parentId: parent.id } });
  ok(r.status === 201, "回复成功");
  const reply = r.data.comment;

  r = await req(`/api/admin/comments?search=${encodeURIComponent(page.replace(/\/+$/, ""))}`, { jar: jarAdmin });
  ok(r.status === 200 && r.data.items.length === 2 && r.data.items.some((x) => x.id === parent.id), "后台按页面搜到新评论");
  const parentItem = r.data.items.find((x) => x.id === parent.id);
  ok(parentItem.replyCount === 1 && parentItem.author.email === emailB, "后台评论带回复数与作者邮箱");

  r = await req(`/api/admin/comments/${parent.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { content: "" } });
  ok(r.status === 400 && r.data.code === "EMPTY_COMMENT", "后台编辑为空被拒绝");
  r = await req(`/api/admin/comments/${parent.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { content: "字".repeat(2001) } });
  ok(r.status === 400 && r.data.code === "COMMENT_TOO_LONG", "后台编辑超过 2000 字被拒绝");
  r = await req(`/api/admin/comments/${parent.id}`, { method: "PATCH", jar: jarUser, headers: adminOrigin, body: { content: "普通用户越权改" } });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "普通用户不能编辑评论");

  const editedContent = "管理员改过的新内容：**加粗**、`代码`、~~删除线~~，还带原版表情 [[emoji:bilibili/bb_cute]]";
  const beforeEdit = Date.now();
  r = await req(`/api/admin/comments/${parent.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { content: `  ${editedContent}  ` } });
  ok(r.status === 200 && r.data.ok && r.data.comment.content === editedContent, "管理员编辑评论成功并自动 trim");
  ok(new Date(r.data.comment.updatedAt).getTime() >= beforeEdit - 1000, "编辑后 updatedAt 已刷新");
  r = await req(`/api/comments?page=${encodeURIComponent(page)}`, { jar: jarAdmin });
  ok(r.status === 200 && r.data.items.find((x) => x.id === parent.id)?.content === editedContent, "前台评论接口立即读到编辑后的 Markdown 内容");

  r = await req(`/api/admin/comments/${parent.id}`, { method: "DELETE", jar: jarAdmin, headers: adminOrigin });
  ok(r.status === 200 && r.data.ok && r.data.deletedReplies === 1, "管理员删除主楼并级联删除 1 条回复");
  r = await req(`/api/comments?page=${encodeURIComponent(page)}`);
  ok(r.data.items.length === 0, "前台列表确认主楼和回复都没了");
  r = await req(`/api/admin/comments/${parent.id}`, { method: "DELETE", jar: jarAdmin, headers: adminOrigin });
  ok(r.status === 404 && r.data.code === "COMMENT_NOT_FOUND", "删除不存在的评论返回 404");

  console.log("\n[用户管理：列表 / 封禁 / 踢下线 / 禁止登录 / 解封]");
  r = await req(`/api/admin/users?search=${encodeURIComponent(emailB)}`, { jar: jarAdmin });
  ok(r.status === 200 && r.data.items.length === 1 && r.data.items[0].id === normalUser.id, "后台按邮箱搜索到普通用户");
  ok(r.data.items[0].role === "user" && r.data.items[0].banned === false && r.data.items[0].commentCount === 0, "用户列表带角色 / 封禁状态 / 评论数");
  r = await req(`/api/admin/users?search=${encodeURIComponent(emailA)}`, { jar: jarAdmin });
  ok(r.data.items[0].role === "admin" && r.data.items[0].isSelf === true, "用户列表标记管理员和当前账号");
  r = await req(`/api/admin/users?search=${encodeURIComponent("legacy.tink.kz.ci")}&pageSize=50`, { jar: jarAdmin });
  ok(r.data.items.some((u) => u.legacy === true), "用户列表标记 Waline 旧用户");

  r = await req(`/api/admin/users/${adminUser.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { banned: true } });
  ok(r.status === 400 && r.data.code === "CANNOT_BAN_SELF", "管理员不能封禁自己");
  r = await req(`/api/admin/users/${normalUser.id}`, { method: "PATCH", jar: jarUser, headers: adminOrigin, body: { banned: true } });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "普通用户不能封禁别人");

  r = await req(`/api/admin/users/${normalUser.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { banned: true, banReason: "测试封禁原因" } });
  ok(r.status === 200 && r.data.user.banned === true && r.data.user.banReason === "测试封禁原因", "管理员封禁普通用户并记录原因");

  r = await req("/api/auth/get-session", { jar: jarUser });
  ok(r.data === null || r.data?.user === null, "封禁后原有登录会话立即失效");
  r = await req("/api/comments?page=%2Fp%2Fhello-world", { jar: jarUser });
  ok(r.data.items.every((x) => x.isOwn === false), "封禁后旧 cookie 不再被当作登录用户");
  r = await req("/api/comments", { method: "POST", jar: jarUser, headers: adminOrigin, body: { page, content: "封禁后尝试发评论" } });
  ok(r.status === 401, "封禁后旧 cookie 发评论返回 401");
  r = await req("/api/auth/sign-in/email", { method: "POST", jar: jarUser, headers: { Origin: base, ...captcha }, body: { email: emailB, password } });
  ok(r.status === 403 && String(r.data.message || "").includes("封禁"), "封禁用户无法重新登录");

  r = await req("/api/admin/me", { jar: jarAdmin });
  ok(r.data.stats.bannedUsers === 1, "统计中的已封禁用户数 +1");

  r = await req(`/api/admin/users/${normalUser.id}`, { method: "PATCH", jar: jarAdmin, headers: adminOrigin, body: { banned: false } });
  ok(r.status === 200 && r.data.user.banned === false && r.data.user.banReason === null, "管理员解除封禁并清空原因");
  r = await req("/api/auth/sign-in/email", { method: "POST", jar: jarUser, headers: { Origin: base, ...captcha }, body: { email: emailB, password } });
  ok(r.status === 200 && r.data.user?.id === normalUser.id, "解封后用户可以重新登录");
  r = await req("/api/admin/comments", { jar: jarUser });
  ok(r.status === 403 && r.data.code === "FORBIDDEN", "解封后依然不是管理员");

  console.log("\n[CORS 预检]");
  const preflight = await fetch(`${base}/api/admin/comments/waline-18`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://tink.kz.ci",
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "content-type",
    },
  });
  ok(preflight.status === 204, "管理接口预检返回 204");
  ok(preflight.headers.get("access-control-allow-origin") === "https://tink.kz.ci", "管理接口预检带 Allow-Origin");
  ok(preflight.headers.get("access-control-allow-credentials") === "true", "管理接口预检允许携带 cookie");
  ok(/PATCH/i.test(preflight.headers.get("access-control-allow-methods") || ""), "管理接口预检允许 PATCH");

  console.log(`\n全部通过：${passed} 项管理后台检查`);
} catch (error) {
  console.error("\n管理后台检查失败：", error.message);
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
}
