// 把 Waline 导出的 JSON 迁移成 TinkAuth 的 legacy 用户 + 评论。
// 用法：
//   node scripts/import-waline.mjs "D:\path\waline.json" --posts "D:\...\blog\content\posts" --out ".preview/waline-import.sql"
//   node scripts/import-waline.mjs "D:\path\waline.json" --posts "..." --apply
//
// 说明：
// - 只迁移 status=approved 的真实评论；spam 和站长手动删除后留下的“此评论类型为AD”占位会跳过。
// - 旧评论者会建成 legacy 用户（随机 id、合成邮箱、没有密码，不能直接登录），不会占用真实邮箱。
// - Waline 的旧页面地址按 Hugo 文章的 aliases -> slug 映射成新地址。
// - 评论 id 固定为 waline-<objectId>，可重复执行（ON CONFLICT DO NOTHING）。
// - 加 --update 时，已存在的评论会同步最新 content（用于表情标记升级）。
// - Waline 的点赞、置顶、评论者网址不迁移；表情图片会转成 [[emoji:包/文件名]] 标记，
//   由前端用本地 /emoji/waline/ 下的原图渲染（bmoji 小黄脸 + bilibili 大表情）。
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const argv = process.argv.slice(2);
const input = argv.find((a) => !a.startsWith("--") && argv[argv.indexOf(a) - 1] !== "--posts" && argv[argv.indexOf(a) - 1] !== "--out");
if (!input) {
  console.error('用法：node scripts/import-waline.mjs "<waline.json>" --posts "<Hugo content/posts 目录>" [--out file.sql | --apply]');
  process.exit(1);
}
function option(name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}
const postsDir = option("--posts") || process.env.HUGO_POSTS_DIR;
const outFile = option("--out") || process.env.WALINE_SQL_OUT;
const apply = argv.includes("--apply");
const updateExisting = argv.includes("--update");
if (!postsDir) {
  console.error("缺少 --posts：需要 Hugo 的 content/posts 目录来把旧链接映射到新 slug。");
  process.exit(1);
}

const exportData = JSON.parse(await readFile(input, "utf8"));
const rawComments = exportData?.data?.Comment;
const rawUsers = exportData?.data?.Users || [];
if (!Array.isArray(rawComments)) {
  console.error("这个文件里没有 data.Comment，不像是 Waline 导出。");
  process.exit(1);
}

/* ---------- 1. Hugo 旧链接 -> 新链接 ---------- */
const aliasToPage = new Map();
for (const entry of await readdir(postsDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = join(postsDir, entry.name, "index.md");
  if (!existsSync(file)) continue;
  const text = await readFile(file, "utf8");
  const fm = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || "";
  const lines = fm.split(/\r?\n/);
  const slugLine = lines.find((line) => line.startsWith("slug:"));
  const slug = slugLine ? slugLine.slice(5).trim().replace(/^["']|["']$/g, "") : "";
  if (!slug) continue;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith("aliases:")) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const match = lines[j].match(/^\s+-\s+(.*)$/);
      if (!match) {
        if (lines[j].trim() && !lines[j].startsWith(" ")) break;
        continue;
      }
      const alias = match[1].trim().replace(/^["']|["']$/g, "");
      aliasToPage.set(alias.replace(/\/+$/, "") || "/", `/p/${slug}`);
    }
  }
}

/* ---------- 2. 过滤与身份归并 ---------- */
const isDeletedPlaceholder = (text) => /^此评论类型为AD/.test(text) || text.includes("站猪已将此评论删除");
const usersById = new Map(rawUsers.map((u) => [u.objectId, u]));
const usersByEmail = new Map(
  rawUsers.filter((u) => u.email).map((u) => [String(u.email).trim().toLowerCase(), u]),
);
const usersByGithub = new Map(
  rawUsers.filter((u) => u.github).map((u) => [String(u.github).trim().toLowerCase(), u]),
);

function githubFromLink(link) {
  const match = String(link || "").match(/github\.com\/([^/?#]+)/i);
  return match ? match[1] : "";
}
function githubFromNoreply(mail) {
  const m = String(mail || "").trim().match(/^([^@]+)@users\.noreply\.github\.com$/i);
  if (!m) return "";
  return m[1].replace(/^\d+\+/, "");
}
function resolveIdentity(comment) {
  let wu = null;
  if (comment.user_id != null && usersById.has(comment.user_id)) wu = usersById.get(comment.user_id);
  if (!wu && comment.mail) wu = usersByEmail.get(String(comment.mail).trim().toLowerCase()) || null;
  const github = githubFromLink(comment.link) || githubFromNoreply(comment.mail);
  if (!wu && github) wu = usersByGithub.get(github.toLowerCase()) || null;
  if (wu) return { key: `user:${wu.objectId}`, walineUser: wu, github: wu.github || github || "" };
  if (github) return { key: `github:${github.toLowerCase()}`, walineUser: null, github };
  const mail = String(comment.mail || "").trim().toLowerCase();
  if (mail) return { key: `mail:${mail}`, walineUser: null, github: "" };
  return { key: `nick:${comment.nick || "anonymous"}|${comment.link || ""}`, walineUser: null, github: "" };
}
const shortHash = (value) => createHash("sha256").update(value).digest("hex").slice(0, 16);
const esc = (value) => (value === null || value === undefined ? "NULL" : `'${String(value).replace(/'/g, "''")}'`);
function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}
function convertComment(raw) {
  let text = String(raw || "").replace(/\r\n?/g, "\n");
  // Waline 的 bmoji / bilibili 表情图片 -> [[emoji:包/文件名]]，保留原图而不是换近似 emoji
  text = text.replace(/<img\b[^>]*\balt=["']([^"']+)["'][^>]*>/gi, (tag, alt) => {
    const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
    const src = srcMatch ? srcMatch[1] : "";
    const guessedPack = /\/bmoji\//i.test(src)
      ? "bmoji"
      : /\/bilibili\//i.test(src)
        ? "bilibili"
        : String(alt).startsWith("bmoji_")
          ? "bmoji"
          : String(alt).startsWith("bb_")
            ? "bilibili"
            : "";
    const safeName = String(alt || "").replace(/[^a-z0-9_-]/gi, "").toLowerCase();
    if (guessedPack && safeName) return `[[emoji:${guessedPack}/${safeName}]]`;
    return alt ? `[${alt}]` : "";
  });
  // HTML 链接 -> 文字（网址）
  text = text.replace(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => {
    const cleanLabel = String(label).replace(/<[^>]+>/g, "").trim();
    return `${cleanLabel}（${href}）`;
  });
  // Markdown 链接 -> 文字（网址），前端会把裸网址变成可点击链接
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1（$2）");
  // 其余 HTML 只保留换行，再剥掉标签
  text = text.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "");
  text = decodeEntities(text);
  return text.replace(/\n{3,}/g, "\n\n").trim().slice(0, 2000);
}

const profiles = new Map();
const included = [];
const skipped = [];

for (const comment of rawComments) {
  const id = `waline-${comment.objectId}`;
  if (comment.status !== "approved") {
    skipped.push({ id, reason: `status=${comment.status}`, url: comment.url, nick: comment.nick });
    continue;
  }
  if (isDeletedPlaceholder(comment.comment)) {
    skipped.push({ id, reason: "站长已删除的占位评论", url: comment.url, nick: comment.nick });
    continue;
  }
  const oldPage = String(comment.url || "").replace(/\/+$/, "") || "/";
  const page = aliasToPage.get(oldPage);
  if (!page) {
    skipped.push({ id, reason: "页面未匹配到新文章", url: comment.url, nick: comment.nick });
    continue;
  }
  const identity = resolveIdentity(comment);
  if (!profiles.has(identity.key)) {
    const nicks = new Map();
    for (const item of rawComments) {
      if (item.status !== "approved" || isDeletedPlaceholder(item.comment)) continue;
      if (resolveIdentity(item).key !== identity.key) continue;
      nicks.set(item.nick, (nicks.get(item.nick) || 0) + 1);
    }
    const mostCommonNick = [...nicks.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || comment.nick || "Waline 访客";
    let image = null;
    if (identity.walineUser?.avatar) image = identity.walineUser.avatar;
    else if (identity.github) image = `https://github.com/${identity.github}.png`;
    profiles.set(identity.key, {
      key: identity.key,
      id: `waline-u-${shortHash(identity.key)}`,
      name: identity.walineUser?.display_name || mostCommonNick,
      image,
    });
  }
  const content = convertComment(comment.comment);
  if (!content) {
    skipped.push({ id, reason: "内容为空", url: comment.url, nick: comment.nick });
    continue;
  }
  included.push({ ...comment, id, page, content, profileId: profiles.get(identity.key).id });
}

// 给 legacy 用户写合成邮箱：不占用原邮箱，也不会和以后真实注册冲突
for (const profile of profiles.values()) {
  profile.email = `waline-${shortHash(profile.key)}@legacy.tink.kz.ci`;
  const times = included
    .filter((c) => c.profileId === profile.id)
    .map((c) => new Date(c.insertedAt || c.createdAt).getTime())
    .filter((n) => Number.isFinite(n));
  profile.createdAt = new Date(Math.min(...times)).toISOString();
}

/* ---------- 3. 生成 SQL ---------- */
included.sort((a, b) => Number(a.objectId) - Number(b.objectId));
const includedIds = new Set(included.map((c) => c.id));
const profileRows = [...profiles.values()].map(
  (p) =>
    `  (${esc(p.id)}, ${esc(p.name)}, ${esc(p.email)}, false, ${esc(p.image)}, ${esc(p.createdAt)}::timestamptz, ${esc(p.createdAt)}::timestamptz)`,
);
const commentRows = included.map((c) => {
  let parentId = null;
  if (c.pid != null) {
    const parentIdCandidate = `waline-${c.pid}`;
    const parent = rawComments.find((item) => item.objectId === c.pid);
    if (parent && includedIds.has(parentIdCandidate) && parent.pid == null && (parent.url || "").replace(/\/+$/, "") === (c.url || "").replace(/\/+$/, "")) {
      parentId = parentIdCandidate;
    }
  }
  const ipDigest = createHash("sha256").update(String(c.ip || `waline:${c.objectId}`)).digest("hex").slice(0, 32);
  const createdAt = new Date(c.insertedAt || c.createdAt).toISOString();
  const updatedAt = new Date(c.updatedAt || c.insertedAt || c.createdAt).toISOString();
  return `  (${esc(c.id)}, ${esc(c.page)}, ${esc(c.profileId)}, ${parentId ? esc(parentId) : "NULL"}, ${esc(c.content)}, ${esc(`waline-legacy-${ipDigest}`)}, ${esc(createdAt)}::timestamptz, ${esc(updatedAt)}::timestamptz)`;
});

const insertUsers = `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt") VALUES\n${profileRows.join(",\n")}\nON CONFLICT ("id") DO NOTHING;`;
const commentConflict = updateExisting
  ? "ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, updated_at = EXCLUDED.updated_at;"
  : "ON CONFLICT (id) DO NOTHING;";
const insertComments = `INSERT INTO comments (id, page, user_id, parent_id, content, ip_hash, created_at, updated_at) VALUES\n${commentRows.join(",\n")}\n${commentConflict}`;

console.log(`读入 Waline 导出：${rawComments.length} 条评论，${rawUsers.length} 个旧用户`);
console.log(`可迁移：${included.length} 条评论，${profiles.size} 个 legacy 用户`);
const byPage = {};
for (const c of included) byPage[c.page] = (byPage[c.page] || 0) + 1;
console.log("按新页面分布：");
for (const [page, count] of Object.entries(byPage)) console.log(`  ${page}  ${count} 条`);
console.log("跳过：");
for (const s of skipped) console.log(`  ${s.id}  ${s.reason}  (${s.url} / ${s.nick})`);
console.log("Legacy 用户：");
for (const p of profiles.values()) console.log(`  ${p.name}  ${p.id}  ${p.email}`);

if (outFile) {
  await mkdir(dirname(resolve(outFile)), { recursive: true });
  await writeFile(resolve(outFile), `${insertUsers}\n\n${insertComments}\n`, "utf8");
  console.log(`SQL 已写入：${resolve(outFile)}`);
}

if (apply) {
  if (!process.env.DATABASE_URL) {
    console.error("--apply 需要设置环境变量 DATABASE_URL。");
    process.exit(1);
  }
  const { default: pg } = await import("pg");
  const isLocal = /(?:localhost|127\.0\.0\.1)/.test(process.env.DATABASE_URL);
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    const usersResult = await client.query(insertUsers);
    const commentsResult = await client.query(insertComments);
    await client.query("COMMIT");
    console.log(`已写入数据库：legacy 用户新增 ${usersResult.rowCount}，评论新增 ${commentsResult.rowCount}`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("导入失败，已回滚：" + error.message);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}
