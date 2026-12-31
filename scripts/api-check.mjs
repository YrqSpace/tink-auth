// 接口集成自检：需要先 npm run dev（本地 PGlite + 模拟 Capcat）。
// 用法：npm run test:api
import pg from "pg";

const base = (process.env.API_BASE || "http://localhost:3000").replace(/\/+$/, "");
const pgPort = Number(process.env.DEV_PG_PORT || 54329);
const stamp = Date.now();
const page = `/p/api-check-${stamp}/`;
const normalizedPage = `/p/api-check-${stamp}`;
const captcha = { "x-captcha-response": "local-dev-token" };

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
  const list = response.headers.getSetCookie?.() || [];
  for (const raw of list) {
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
  if (jar && jar.size > 0) {
    finalHeaders.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  }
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

async function postComment(jar, content, extra = {}) {
  const { headers = {}, captcha: withCaptcha = true, ...rest } = extra;
  return req("/api/comments", {
    method: "POST",
    jar,
    headers: { Origin: base, ...(withCaptcha ? captcha : {}), ...headers },
    body: { page, content, ...rest },
  });
}

const emailA = `api-a-${stamp}@example.com`;
const emailB = `api-b-${stamp}@example.com`;
const password = "testpass123";
const jarA = makeJar();
const jarA2 = makeJar();
const jarB = makeJar();
let db;
let userA;
let firstComment;

try {
  console.log("\n[账号：注册 / 登录 / 会话]");

  let r = await req("/api/auth/sign-up/email", {
    method: "POST",
    headers: { Origin: base },
    body: { name: "接口测试A", email: emailA, password },
  });
  ok(r.status === 400 && r.data.code === "MISSING_RESPONSE", "注册不带 Capcat 被拦截（MISSING_RESPONSE）");

  r = await req("/api/auth/sign-up/email", {
    method: "POST",
    jar: jarA,
    headers: { Origin: base, ...captcha },
    body: { name: "接口测试A", email: emailA, password },
  });
  ok(r.status === 200 && r.data.user?.email === emailA, "注册成功并返回用户");
  userA = r.data.user;
  ok([...jarA.keys()].some((name) => name.includes("session_token")), "注册后种下 tink session cookie");

  r = await req("/api/auth/get-session", { jar: jarA });
  ok(r.status === 200 && r.data?.user?.id === userA.id, "get-session 能识别登录态");

  r = await req("/api/auth/sign-up/email", {
    method: "POST",
    headers: { Origin: base, ...captcha },
    body: { name: "重复邮箱", email: emailA, password },
  });
  ok(r.status >= 400 && r.data?.code, `重复邮箱注册被拒绝（${r.status} ${r.data?.code || ""}）`);

  r = await req("/api/auth/sign-up/email", {
    method: "POST",
    headers: { Origin: base, ...captcha },
    body: { name: "短密码", email: `api-short-${stamp}@example.com`, password: "1234567" },
  });
  ok(r.status === 400 && r.data?.code === "PASSWORD_TOO_SHORT", "7 位密码被拒绝（PASSWORD_TOO_SHORT）");

  console.log("\n[账号接口 CORS：供 tink.kz.ci 跨子域调用]");

  const authPreflight = await fetch(`${base}/api/auth/sign-in/email`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:1313",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-captcha-response",
    },
  });
  ok(authPreflight.status === 204, "账号接口预检返回 204（不再被 CAPTCHA 校验拦截）");
  ok(authPreflight.headers.get("access-control-allow-origin") === "http://localhost:1313", "账号接口预检带 Allow-Origin");
  ok(authPreflight.headers.get("access-control-allow-credentials") === "true", "账号接口预检允许携带 cookie");
  ok(/x-captcha-response/i.test(authPreflight.headers.get("access-control-allow-headers") || ""), "预检允许 x-captcha-response 头");

  r = await req("/api/auth/get-session", { jar: jarA, headers: { Origin: "http://localhost:1313" } });
  ok(r.status === 200 && r.headers.get("access-control-allow-origin") === "http://localhost:1313", "账号接口实际响应带 Allow-Origin");
  ok(r.headers.get("access-control-allow-credentials") === "true", "账号接口实际响应允许携带 cookie");

  console.log("\n[评论：未登录 / CORS / 新账号风控]");

  r = await req("/api/comments", { method: "POST", headers: { Origin: base }, body: { page, content: "未登录" } });
  ok(r.status === 401 && r.data.code === "UNAUTHORIZED", "未登录发评论返回 401");

  const preflight = await fetch(`${base}/api/comments`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:1313",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-captcha-response",
    },
  });
  ok(preflight.status === 204, "白名单来源预检返回 204");
  ok(preflight.headers.get("access-control-allow-origin") === "http://localhost:1313", "预检带正确 Allow-Origin");
  ok(preflight.headers.get("access-control-allow-credentials") === "true", "预检允许携带 cookie");

  r = await req("/api/comments", {
    method: "POST",
    jar: jarA,
    headers: { Origin: "http://evil.example.com" },
    body: { page, content: "跨站伪造" },
  });
  ok(r.status === 403 && r.data.code === "ORIGIN_NOT_ALLOWED", "非白名单来源写操作被拒绝（CSRF 防护）");

  r = await postComment(jarA, "新账号第一条评论", { captcha: false });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "新账号发评论触发 CAPTCHA_REQUIRED");

  r = await postComment(jarA, "新账号第一条评论", { headers: captcha });
  ok(r.status === 201 && r.data.ok && r.data.captchaVerified === true, "带验证 token 重试成功，captchaVerified=true");
  firstComment = r.data.comment;
  ok(firstComment.page === normalizedPage && firstComment.isOwn === true, "page 去掉末尾斜杠并标记 isOwn");
  ok(typeof firstComment.author.name === "string" && firstComment.author.name === "接口测试A", "评论带作者昵称");

  console.log("\n[评论：每次发送都要点一下 Capcat 验证]");

  db = new pg.Pool({
    connectionString: `postgresql://postgres@127.0.0.1:${pgPort}/postgres`,
    max: 1,
  });
  await db.query(`UPDATE "user" SET "createdAt" = NOW() - INTERVAL '1 hour' WHERE id = $1`, [userA.id]);
  const ageComments = () =>
    db.query("UPDATE comments SET created_at = NOW() - INTERVAL '20 minutes' WHERE page = $1", [normalizedPage]);
  await ageComments();

  r = await postComment(jarA, "老账号的普通评论，也要点一下验证");
  ok(r.status === 201 && r.data.captchaVerified === true, "老账号带验证 token 正常发布，captchaVerified=true");
  const normalComment = r.data.comment;

  await ageComments();
  // 即使内容命中风控规则，没有 token 也一律拒绝
  r = await postComment(jarA, "推荐 https://example.com 和 https://example.org 两个网站", { captcha: false });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "两个链接触发 CAPTCHA_REQUIRED");
  r = await postComment(jarA, "推荐 https://example.com 和 https://example.org 两个网站", { headers: captcha });
  ok(r.status === 201 && r.data.captchaVerified === true, "链接评论验证后正常发布");

  await ageComments();
  r = await postComment(jarA, "重复内容测试");
  ok(r.status === 201 && r.data.captchaVerified === true, "首次发送某内容带验证正常发布");
  r = await postComment(jarA, "重复内容测试", { captcha: false });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "十分钟内重复内容触发 CAPTCHA_REQUIRED");
  r = await postComment(jarA, "重复内容测试", { headers: captcha });
  ok(r.status === 201 && r.data.captchaVerified === true, "重复内容验证后正常发布");

  await ageComments();
  r = await postComment(jarA, "频率测试 1");
  ok(r.status === 201 && r.data.captchaVerified === true, "一分钟内第 1 条带验证发布");
  r = await postComment(jarA, "频率测试 2");
  ok(r.status === 201 && r.data.captchaVerified === true, "一分钟内第 2 条带验证发布");
  r = await postComment(jarA, "频率测试 3", { captcha: false });
  ok(r.status === 403 && r.data.code === "CAPTCHA_REQUIRED", "一分钟内第 3 条触发 CAPTCHA_REQUIRED");
  r = await postComment(jarA, "频率测试 3", { headers: captcha });
  ok(r.status === 201 && r.data.captchaVerified === true, "频率风控验证后正常发布");

  console.log("\n[回复 / 归属 / 删除 / 内容校验]");

  await ageComments();
  r = await postComment(jarA, "这是一条主楼评论");
  ok(r.status === 201, "发表主楼评论");
  const parent = r.data.comment;
  r = await postComment(jarA, "这是主楼的回复", { parentId: parent.id });
  ok(r.status === 201 && r.data.comment.parentId === parent.id, "回复主楼成功，parentId 正确");
  const reply = r.data.comment;

  r = await postComment(jarA, "回复的回复", { parentId: reply.id });
  ok(r.status === 400 && r.data.code === "REPLY_DEPTH", "不允许回复二级回复（REPLY_DEPTH）");

  r = await postComment(jarA, "空评论", { parentId: "not-exist" });
  ok(r.status === 400 && r.data.code === "INVALID_PARENT", "不存在的父评论被拒绝（INVALID_PARENT）");

  r = await postComment(jarA, "   ");
  ok(r.status === 400 && r.data.code === "EMPTY_COMMENT", "纯空格评论被拒绝（EMPTY_COMMENT）");

  r = await postComment(jarA, "字".repeat(2001));
  ok(r.status === 400 && r.data.code === "COMMENT_TOO_LONG", "超过 2000 字被拒绝（COMMENT_TOO_LONG）");

  r = await req(`/api/comments?page=${encodeURIComponent(page)}`, { jar: jarA });
  ok(r.status === 200 && r.data.ok && Array.isArray(r.data.items), "评论列表可以公开读取");
  ok(r.data.items.length >= 6, `列表包含已发表评论（${r.data.items.length} 条）`);
  ok(r.data.items.every((item) => item.page === normalizedPage), "列表按规范化后的 page 归属");
  ok(r.data.items.some((item) => item.id === reply.id && item.parentId === parent.id), "列表包含回复关系");
  ok(r.data.items.every((item) => item.isOwn === true), "登录用户看到的评论标记 isOwn=true");

  r = await req(`/api/comments?page=${encodeURIComponent(page)}`);
  ok(r.data.items.every((item) => item.isOwn === false), "未登录查看时 isOwn=false");

  // 第二个账号
  r = await req("/api/auth/sign-up/email", {
    method: "POST",
    jar: jarB,
    headers: { Origin: base, ...captcha },
    body: { name: "接口测试B", email: emailB, password },
  });
  ok(r.status === 200 && r.data.user?.email === emailB, "第二个账号注册成功");

  r = await req(`/api/comments/${normalComment.id}`, { method: "DELETE", jar: jarB, headers: { Origin: base } });
  ok(r.status === 403 && r.data.code === "NOT_COMMENT_OWNER", "不能删除别人的评论（NOT_COMMENT_OWNER）");

  r = await req(`/api/comments/${normalComment.id}`, { method: "DELETE", headers: { Origin: base } });
  ok(r.status === 401 && r.data.code === "UNAUTHORIZED", "未登录不能删除评论");

  r = await req(`/api/comments/${normalComment.id}`, { method: "DELETE", jar: jarA, headers: { Origin: base } });
  ok(r.status === 200 && r.data.ok, "作者可以删除自己的评论");

  r = await req(`/api/comments/${parent.id}`, { method: "DELETE", jar: jarA, headers: { Origin: base } });
  ok(r.status === 200 && r.data.ok, "作者可以删除自己的主楼评论");
  r = await req(`/api/comments?page=${encodeURIComponent(page)}`, { jar: jarA });
  ok(!r.data.items.some((item) => item.id === parent.id || item.id === reply.id), "删除主楼后回复级联删除");

  r = await req("/api/comments/does-not-exist", { method: "DELETE", jar: jarA, headers: { Origin: base } });
  ok(r.status === 404 && r.data.code === "COMMENT_NOT_FOUND", "删除不存在的评论返回 404");

  console.log("\n[退出 / 重新登录 / 错误密码]");

  r = await req("/api/auth/sign-out", { method: "POST", jar: jarA, headers: { Origin: base }, body: {} });
  ok(r.status === 200, "退出登录成功");
  r = await req("/api/auth/get-session", { jar: jarA });
  ok(r.data === null || r.data?.user === null, "退出后 get-session 不再返回用户");

  r = await req("/api/auth/sign-in/email", {
    method: "POST",
    jar: jarA2,
    headers: { Origin: base },
    body: { email: emailA, password },
  });
  ok(r.status === 400 && r.data.code === "MISSING_RESPONSE", "登录不带 Capcat 被拦截");

  r = await req("/api/auth/sign-in/email", {
    method: "POST",
    jar: jarA2,
    headers: { Origin: base, ...captcha },
    body: { email: emailA, password: "wrongpass123" },
  });
  ok(r.status === 401 && r.data.code === "INVALID_EMAIL_OR_PASSWORD", "错误密码返回 401 INVALID_EMAIL_OR_PASSWORD");

  r = await req("/api/auth/sign-in/email", {
    method: "POST",
    jar: jarA2,
    headers: { Origin: base, ...captcha },
    body: { email: emailA, password },
  });
  ok(r.status === 200 && r.data.user?.id === userA.id, "正确密码登录成功");
  r = await req("/api/auth/get-session", { jar: jarA2 });
  ok(r.data?.user?.id === userA.id, "重新登录后会话恢复");
  r = await req(`/api/comments?page=${encodeURIComponent(page)}`, { jar: jarA2 });
  ok(r.data.items.some((item) => item.id === firstComment.id && item.isOwn === true), "重新登录后评论归属仍是本人");

  r = await req("/api/config");
  ok(
    r.status === 200 &&
      r.data.ok &&
      r.data.capcatMock === true &&
      r.data.capcatAuthSiteKey &&
      r.data.capcatCommentSiteKey &&
      r.data.capcatAuthEndpoint &&
      r.data.capcatCommentEndpoint &&
      r.data.aiEnabled === true,
    "公开配置接口返回 Capcat 本地模拟参数",
  );

  console.log(`\n全部通过：${passed} 项接口检查`);
} catch (error) {
  console.error("\n接口检查失败：", error.message);
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
}
