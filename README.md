# tink-auth

Tinkerlog 的统一账号与评论区：**Better Auth + Neon Postgres + Vercel + Cloudflare Worker**。
注册、登录、评论共用同一套用户体系和同一个登录 Cookie；以后博客上再加需要登录的功能，直接复用这套会话即可。

项目与 Hugo 博客完全分开，目录：`D:\项目\自建\tink-auth`。

---

## 已经做好了什么

- **统一账号**：邮箱 + 密码注册 / 登录 / 退出 / 获取当前用户，基于 Better Auth 1.7.32。
- **第三方登录**：GitHub、BlogsClub（博客俱乐部 OAuth）和 Microsoft 账户；对应环境变量配齐后登录弹窗才显示按钮，登录前同样要过 Capcat 验证。
- **共享登录态**：Cookie 为 `HttpOnly`、`SameSite=Lax`、生产环境 `Secure`，作用域 `.tink.kz.ci`，`api.tink.kz.ci` 写入后，`tink.kz.ci` 以及以后任何 `*.tink.kz.ci` 服务都能用。
- **人机验证**：
- 注册、登录 **每次都验证**（Capcat 托管人机验证；登录/注册用配置了图形题的站点）。
- 发表评论 **每次都点一下验证**（Capcat 普通站点，只点复选框，不出图形题）。
- **自建评论区**：按页面 slug 读取、发表、回复（只支持两层：主楼 + 回复）、删除自己的评论（删主楼会级联删除回复）。登录用户的名字 / 头像来自统一账号。
- **评论风控**：短时间刷评、刚注册的新号、同 IP 连刷、重复内容、链接过多、广告文案、刷屏字符仍会统计原因，但验证改为每次评论都必须先完成 Capcat 点击验证。
- **AI 助手**：Cloudflare Workers AI（默认 `@cf/zai-org/glm-4.7-flash`）驱动全站聊天助手和评论区每条评论的自动 AI 回复；AI 回复以内置账号「小鲸鱼」写入评论表。
- **本地零依赖预览**：`npm run dev` 自动用 PGlite（本地文件数据库）+ 模拟 Capcat，不碰 Neon，也不需要任何 key，就能把注册、登录、评论完整跑一遍。
- **B 站表情包**：评论输入框自带表情面板，使用 Waline 同款 `bmoji`（小黄脸）和 `bilibili`（大表情）原图，图片已本地化到 `public/emoji/waline/`，不依赖 unpkg。
- **Waline 迁移脚本**：`scripts/import-waline.mjs` 可把 Waline 导出的 JSON 迁成 legacy 用户 + 评论，按 Hugo 的 aliases 把旧链接映射到新 slug，保留回复关系和原来的表情图片。
- **线上状态页**：`public/index.html` 是一张极简状态页，主文案 `TinkerLog'Auth服务上班ing`，部署在 Vercel 根路径。
- **本地演示页**：仿博客文章页已移到 `dev/`，只在 `npm run dev` 时通过 `/__demo` 提供，不会随 Vercel 部署到线上。
- **自定义域反代**：`worker/tink-auth-proxy.js` 是 Cloudflare Worker 源码，把 `https://api.tink.kz.ci` 反代到 Vercel 生产别名，绕开 Vercel 对 `kz.ci` 后缀的域名验证误判。

没有做的（按之前的讨论刻意不做）：邮箱验证码 / 发信、修改密码 / 找回密码、多级回复、评论点赞。Waline 的旧表 `wl_*` 完全没动。

---

## 本地预览（现在就能看）

要求 Node 22+，已在 Node 26 上验证。

```powershell
cd "D:\项目\自建\tink-auth"
npm install
npm run dev
```

打开 <http://localhost:3000> 可以看线上同款状态页；本地演示页在 <http://localhost:3000/__demo>。

- 数据库：`.data/pglite`（本地文件），删掉 `.data` 再启动就是空库。
- Capcat：本地是模拟组件，点一下「我是人类」即可，不联网、不用 key。
- 端口被占用可以换：`$env:PORT=3100; npm run dev`（数据库内部端口会自动往后找）。
- 生产环境不会走模拟：`NODE_ENV=production` 或 `VERCEL=1` 时强制使用真实 Capcat 和 `DATABASE_URL`。

### 可以试的流程

1. 右上角「登录」→ 切到「注册」→ 填昵称、任意邮箱格式、至少 8 位密码 → 点模拟验证码 → 注册并登录。
2. 发一条评论：评论框下面常驻模拟验证码，先点一下验证，再点「发表评论」即可。
3. 每次评论都要重新点一次验证；验证 token 一次性有效。
4. 主楼评论可以「回复」，自己的评论下面有「删除」。
5. 退出后按钮回到「登录」，重新登录后之前的评论重新显示「我」和「删除」。
6. 右上角月亮 / 太阳切换深色模式。

### 自检命令

```powershell
npm test          # 风控纯函数单测（11 项）
npm run test:api  # 接口集成自检（58 项，需要 npm run dev 正在运行）
npm run test:ui   # 无头浏览器点一遍完整流程（需要 dev 正在运行 + 本机 Brave/Chrome）
npm run test:cors # 浏览器实测 http://localhost:1313 → http://localhost:3000 跨源登录与评论
```

`test:api` 会把测试账号的评论时间改旧到 20 分钟前，用来验证每次评论都必须带 Capcat token，以及缺少 token 时风控与验证码拦截仍然生效；只操作本地 PGlite。
`test:ui` 用 `playwright-core` 驱动本机已安装的 Brave / Chrome，测试数据、截图都在 `.preview/`，可随时删除。
`test:cors` 会在 1313 端口临时起一个把 `apiBase` 指向 `http://localhost:3000` 的演示页，模拟博客在 `tink.kz.ci`、账号接口在 `api.tink.kz.ci` 的跨子域场景；跑之前确保 1313 没被占用。
`npm run test:admin` 会自检管理后台接口（权限、评论编辑/删除、用户封禁/解封），需要本地 `npm run dev` 正在运行。

---

## 管理后台 `/admin/`

管理后台和博客共用同一个统一账号：先用普通方式在博客注册 / 登录，然后把该账号提升为管理员。

已有数据库先执行一次 [`db/admin-migration.sql`](db/admin-migration.sql)（给 `"user"` 加 `role`、`banned`、`ban_reason`）；新库直接执行最新的 [`db/schema.sql`](db/schema.sql) 即可。提升管理员：

```sql
UPDATE "user" SET role = 'admin' WHERE lower(email) = lower('你的邮箱');
```

也可以在 Vercel 环境变量里配置 `ADMIN_EMAILS=邮箱1,邮箱2` 作为不需要改数据库的管理员白名单。

后台地址：

- 博客域名：`https://tink.kz.ci/admin/`
- API 域名（Worker 新版放行 `/admin` 后）：`https://api.tink.kz.ci/admin/`
- 本地预览：`http://localhost:1313/admin/`（先在本地点博客右上角登录，用本地 PGlite 里 `role='admin'` 的账号）

功能：

- **评论管理**：分页、按内容 / 作者 / 邮箱 / 页面搜索；查看原始 Markdown 内容与页面链接；在线编辑评论内容（支持 Markdown 和 `[[emoji:...]]` 原版表情标记）；删除任意评论（主楼会级联删除回复）。
- **用户管理**：查看注册用户与 Waline legacy 用户、角色、评论数、加入时间；封禁普通用户（可填原因）会立刻删除其全部 `session` 并禁止再次登录；可随时解除封禁。管理员账号和自己不能被封禁。
- **头像 / 昵称设置**：后台可编辑任意用户的头像和昵称；登录用户也可以在博客顶栏点「设置」修改自己的头像和昵称。头像支持上传本地图片（浏览器裁成 160×160 并压缩为 WebP）、https 图片地址或站内路径，也可以一键移除。`PATCH /api/profile` 为自助接口，`PATCH /api/admin/users/:id` 带 `name` / `image` 字段为管理员接口。
- **权限**：所有 `/api/admin/*` 接口都要求会话对应的 `"user".role = 'admin'`（或 `ADMIN_EMAILS` 白名单）；普通用户/未登录分别返回 403/401；写接口同时校验 Origin 白名单。
- 封禁用户的历史评论会保留，由管理员决定是否删除。

---

## 上线：Neon + Vercel + Cloudflare Worker

### 第 1 步：Neon 建库、建表

1. 登录 Neon，新建 Project（选离得近的区域，比如新加坡），复制 **Pooled connection string**（带 `-pooler` 和 `sslmode=require`）。
2. 建表二选一：
   - 打开 Neon 控制台 → SQL Editor，把 [`db/schema.sql`](db/schema.sql) 整个粘贴进去执行；
   - 或者本地复制 `.env.example` 为 `.env`，填好 `DATABASE_URL`，执行 `npm run db:migrate`。
3. 建好后应该有 5 张表：`user`、`session`、`account`、`verification`、`comments`。前四张是 Better Auth 的，最后一张是评论。

Schema 可以重复执行（`IF NOT EXISTS`）。四张账号表由 Better Auth 1.7.32 生成，原始输出留在 `db/better-auth.generated.sql`；以后升级 Better Auth 版本，先 `npm run gen:schema` 对比差异，再决定怎么迁移。

### 第 2 步：推代码、导入 Vercel

`tink-auth` 是独立项目，单独建一个仓库即可：

```powershell
cd "D:\项目\自建\tink-auth"
git init
git add .
git commit -m "init tink-auth"
# 在 GitHub 新建仓库后：
git remote add origin https://github.com/<你的用户名>/tink-auth.git
git branch -M main
git push -u origin main
```

然后 Vercel → Add New → Project → 导入这个仓库：

- **Root Directory**：如果仓库根目录就是 `tink-auth`，保持 `./`；如果整个 `自建` 文件夹是一个仓库，选 `tink-auth`。
- **Framework Preset**：Other（不需要构建命令）。
- **Build Command / Output Directory**：都留空。`public/` 是静态文件，`api/` 是 Node 函数，Vercel 会自动识别。
- Node.js Version 用 22.x（`package.json` 已声明）。

### 第 3 步：Vercel 环境变量

在 Vercel 项目 → Settings → Environment Variables 填这些（Production 至少填所有标为「是」的项）：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | Neon 的 Pooled connection string |
| `SESSION_SECRET` | 是 | 至少 32 个字符的随机串，用来签会话；也用来派生评论 IP 的 HMAC 哈希。换掉它会让所有人退出登录、旧 IP 哈希全部失效（不影响评论内容） |
| `CAPCAT_AUTH_SITE_KEY` | 是 | Capcat 登录/注册站点 Site Key（图形题站点） |
| `CAPCAT_AUTH_SECRET` | 是 | Capcat 登录/注册站点 Secret |
| `CAPCAT_COMMENT_SITE_KEY` | 是 | Capcat 评论站点 Site Key（只点击站点） |
| `CAPCAT_COMMENT_SECRET` | 是 | Capcat 评论站点 Secret |
| `CLOUDFLARE_ACCOUNT_ID` | 否 | Cloudflare 帐户 ID；和下一项都配上后启用 AI |
| `CLOUDFLARE_AI_TOKEN` | 否 | Cloudflare API Token，权限：帐户 → Workers AI → 读取 |
| `AI_MODEL` | 否 | Workers AI 模型，默认 `@cf/zai-org/glm-4.7-flash` |
| `BETTER_AUTH_URL` | 是 | `https://api.tink.kz.ci`（不要带 `/api/auth`） |
| `SITE_URL` | 是 | `https://tink.kz.ci` |
| `COOKIE_DOMAIN` | 否 | 默认在 `*.tink.kz.ci` 上自动取 `.tink.kz.ci`；换域名时再显式指定 |
| `ALLOWED_ORIGINS` | 否 | 额外允许携带 cookie 调用的来源，逗号分隔，比如把本地 Hugo 预览 `http://localhost:1313` 加进去 |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 否 | GitHub 登录；回调 `https://api.tink.kz.ci/api/auth/callback/github` |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | 否 | Microsoft 个人/工作账户登录；回调 `https://api.tink.kz.ci/api/auth/callback/microsoft`；默认 `MICROSOFT_TENANT_ID=common` |
| `BLOGSCLUB_CLIENT_ID` / `BLOGSCLUB_CLIENT_SECRET` | 否 | BlogsClub OAuth 登录；对应平台开放应用的 AppID / AppKey，回调 `https://api.tink.kz.ci/api/auth/callback/blogsclub` |

改完环境变量需要 **Redeploy** 才生效。

生成 `SESSION_SECRET`：

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 第 4 步：用 Cloudflare Worker 反代 api 子域名

> ⚠️ 不要把 `api.tink.kz.ci` 绑定到 Vercel 的 Domains。Vercel 会把 `kz.ci` 误判成你的主域名，要求到 `_vercel.kz.ci` 加 TXT 记录，而我们只能管理 `tink.kz.ci` 区域，验证不了。Vercel 侧继续用自动分配的生产域名 `tink-auth-kappa.vercel.app` 即可。

在 Cloudflare 控制台：

1. **Workers & Pages → 创建 → Hello World**，Worker 名字填 `tink-auth-proxy`，先点部署。
2. 进入 Worker → **编辑代码**，把 [`worker/tink-auth-proxy.js`](worker/tink-auth-proxy.js) 全部粘贴进去，点 **部署**。它只放行 `/api/*` 和根路径状态页，再原样转发到 `https://tink-auth-kappa.vercel.app`。
3. Worker → **设置 → 域和路由 → 添加 → 自定义域**，填 `api.tink.kz.ci`，让 Cloudflare 自动接管 DNS 与证书；如果已有一条 `api` 的 CNAME 指向 Vercel，按提示删除/替换它（Worker 不需要那条 CNAME 指向 Vercel）。
4. 等证书生效后测试：

   - `https://api.tink.kz.ci/api/config` 返回包含 `capcatAuthSiteKey`、`capcatCommentSiteKey` 和 `authBase: "https://api.tink.kz.ci/api/auth"` 的 JSON；
   - `https://api.tink.kz.ci/` 返回状态页 `TinkerLog'Auth服务上班ing`。

### 第 5 步：Capcat 人机验证

打开 [console.capcat.ai/cn](https://console.capcat.ai/cn)，邮箱注册后建两个站点：

- `TinkAuth-Auth`：登录/注册用，期望在站点设置里启用图形验证（若控制台暂无该开关，则当前只能走默认点击验证）。
- `TinkAuth-Comments`：评论用，保持默认点击验证，不启用图形题。
- 两个站点都绑定 `tink.kz.ci` 和 `http://localhost:*`，把两套 `Site Key` / `secret` 填到 Vercel 对应的四个 `CAPCAT_*` 环境变量。

后端 `lib/capcat.js` 会向 `https://api.capcat.ai/<siteKey>/siteverify` 校验 token；本地开发服务器用 `/__dev/capcat/siteverify` 模拟。

### 第 6 步：验收清单

- `https://api.tink.kz.ci/api/config` 返回正常。
- 注册：不点验证码直接提交会被拦；点完验证码成功注册并自动登录。
- 在 `https://tink.kz.ci` 登录后，打开浏览器开发者工具 → Application → Cookies，能看到 `Domain=.tink.kz.ci` 的 `tink.session_token`（生产带 `__Secure-` 前缀），`HttpOnly`、`Secure` 都为 true。
- 退出后 `get-session` 返回 `null`。
- 在 `https://api.tink.kz.ci` 登录后刷新 `https://tink.kz.ci`，登录态仍在（接入前端组件之后）。

---

## 接入 Hugo 博客

前端组件没有构建依赖：

- [`public/assets/tink-auth.css`](public/assets/tink-auth.css)：所有 `.tk-*` 组件样式，颜色变量挂在 `:root` 和 `[data-theme="dark"]` 上。
- [`public/assets/tink-auth.js`](public/assets/tink-auth.js)：原生 ES Module，导出 `initTinkAuth(options)`。
- [`public/assets/tink-auth-init.js`](public/assets/tink-auth-init.js)：给 Swup / PJAX 主题用的自动挂载脚本，首次进入和 `pjax:complete` 后都会重新初始化；本地 `localhost` 自动连 `http://localhost:3000`，线上自动连 `https://api.tink.kz.ci`。
- `public/emoji/waline/`：B 站两套表情原图（`bmoji` + `bilibili`）和各自的 `info.json`。

把 `tink-auth.css` 放到 `static/css/`，把两个 JS 放到 `static/js/`，把 `emoji/waline` 放到 `static/emoji/waline/`。然后在主题里加挂载点：

```html
<!-- 顶栏右侧：登录按钮 / 头像昵称 / 退出 -->
<div data-tink-auth-user></div>

<!-- 文章页底部：评论区，data-page 用文章永久链接 -->
<div data-tink-comments data-page="{{ .RelPermalink }}"></div>
```

并引入样式和自动挂载脚本：

```html
<link rel="stylesheet" href="/css/tink-auth.css">
<script type="module" src="/js/tink-auth-init.js"></script>
```

`tink-auth-init.js` 会自动：

- 调 `GET {apiBase}/api/config` 取 Capcat 登录/评论站点配置和是否为本地模拟；
- 调 `GET {apiBase}/api/auth/get-session`（带 cookie）判断登录态；
- 维护登录 / 注册弹窗、评论列表、回复、删除，以及登录注册与每次评论的 Capcat 验证。
- 处理 `pjax:complete`，Swup 跳转或后退后重新挂载登录区和评论区。

新版 Solitude 主题已经按这个方式接好：`themes/solitude/layouts/_partials/header.html` 放了 `[data-tink-auth-user]`，`comments.html` 增加了 `tink` 评论组件分支，`hugo.yaml` 里 `params.solitude.comment.use: tink` 并设置 `commentBarrage: false`（关闭主题自带的弹幕按钮，TinkAuth 不使用那个弹幕），`assets/css/custom.css` 末尾有少量适配样式。

样式变量如果要和 Solitude 主题对齐，覆盖 `--tk-primary`、`--tk-surface`、`--tk-text`、`--tk-border` 等即可，详见 CSS 顶部。`dev/demo.css` 只是本地仿博客布局，**接入时不需要**。

### 以后新增需要登录的地方

- **前端**：同域（或同属 `.tink.kz.ci`）的页面直接 `fetch("https://api.tink.kz.ci/api/auth/get-session", { credentials: "include" })`，返回 `{ user, session }` 或 `null`；注册 / 登录调 `/api/auth/sign-in/email` 时记得带 `x-captcha-response`。
- **服务端（其他 Vercel 函数 / 后端）**：把浏览器的 `Cookie` 头转发给 `GET https://api.tink.kz.ci/api/auth/get-session`，返回 `user.id` 就是统一用户 ID；或者连同一个 Neon 库，用同一个 `SESSION_SECRET` 实例化 Better Auth 调 `auth.api.getSession`。
- 新功能的表用 `user_id text references "user"(id)` 关联即可，和 `comments.user_id` 一样。

---

## Waline 旧评论迁移

导出 JSON 后（文件里有邮箱、旧密码哈希，**不要提交到 Git**），运行：

```powershell
node scripts/import-waline.mjs "D:\path\waline.json" `
  --posts "D:\...\blog\content\posts" `
  --out ".preview\waline.sql"
```

先在本地 PGlite 演练只加 `--apply`（先 `npm run dev`）；要更新已导入评论的内容（比如表情标记升级）再追加 `--update`：

```powershell
$env:DATABASE_URL="postgresql://postgres@127.0.0.1:54329/postgres"
node scripts/import-waline.mjs "D:\path\waline.json" --posts "...\content\posts" --update --apply
```

脚本行为：

- 只迁移 `status=approved` 的真实评论；spam 和站长删除后留下的 `此评论类型为AD` 占位会跳过。
- 旧页面地址按 Hugo 文章的 `aliases` 映射到当前的 `/p/:slug`；找不到映射的跳过。
- 评论者按邮箱 / GitHub 账号归并成 legacy 用户：id 固定 `waline-u-<hash>`、邮箱是合成地址 `waline-<hash>@legacy.tink.kz.ci`、没有密码，不能登录，也不会占用以后真实注册的邮箱。
- 评论 id 固定 `waline-<objectId>`，回复关系写进 `parent_id`；可重复执行，加 `--update` 会同步 content。
- Waline 的 `<img class="wl-emoji" ...>` 会转成 `[[emoji:bmoji/文件名]]` 或 `[[emoji:bilibili/文件名]]`，由前端用本地原图渲染；Markdown / HTML 链接转成「文字（网址）」；点赞、置顶、评论者个人网址不迁移。

---

## 接口一览

所有响应都是 JSON。评论接口的成功格式 `{ ok: true, ... }`，失败格式 `{ ok: false, code, message }`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/config` | 公开配置：`capcatAuthSiteKey`、`capcatAuthEndpoint`、`capcatCommentSiteKey`、`capcatCommentEndpoint`、`capcatMock`、`aiEnabled`、`authBase` |
| GET / PATCH | `/api/profile` | 获取 / 修改当前登录用户的昵称和头像（`name`、`image`） |
| POST | `/api/auth/sign-up/email` | 注册，body `{name,email,password}`，header `x-captcha-response`，成功自动登录 |
| POST | `/api/auth/sign-in/email` | 登录，body `{email,password}`，header `x-captcha-response` |
| POST | `/api/auth/sign-out` | 退出登录 |
| GET | `/api/auth/get-session` | 当前会话，未登录返回 `null` |
| GET | `/api/comments?page=/p/xxx` | 某页面的评论列表（按时间正序），带 cookie 时会标记 `isOwn` |
| POST | `/api/comments` | 发评论 / 回复，body `{page, content, parentId?}`；必须带 `x-captcha-response` |
| POST | `/api/ai/chat` | 全站 AI 聊天助手，body `{messages, page?, pageTitle?}` |
| POST | `/api/ai/comment-reply` | 为自己刚发的评论触发 AI 回复，body `{commentId, pageTitle?}`，需要登录 |
| DELETE | `/api/comments/:id` | 删除自己的评论 |

`/api/auth/*` 其它 Better Auth 自带端点（如 `/api/auth/ok`）同样可用，详见 Better Auth 文档。

### 评论错误码

| code | HTTP | 含义 |
| --- | --- | --- |
| `UNAUTHORIZED` | 401 | 未登录或会话失效 |
| `CAPTCHA_REQUIRED` | 403 | 没有带 token，或发评论前没点 Capcat 验证 |
| `CAPTCHA_FAILED` | 403 | token 校验不通过（过期 / 重复使用 / 伪造），前端会重置验证码 |
| `CAPTCHA_UNAVAILABLE` | 503 | 校验服务连不上，或生产环境没配 Secret |
| `ORIGIN_NOT_ALLOWED` | 403 | 写操作的 Origin 不在白名单 |
| `EMPTY_COMMENT` / `COMMENT_TOO_LONG` | 400 | 内容为空 / 超过 2000 字 |
| `INVALID_PARENT` / `REPLY_DEPTH` | 400 | 回复的评论不存在 / 只允许回复主楼 |
| `NOT_COMMENT_OWNER` | 403 | 删别人的评论 |
| `COMMENT_NOT_FOUND` | 404 | 评论不存在 |

### 评论风控规则（`lib/risk.js`）

命中任意一条会被记录为风险原因；无论是否命中，发表评论都要先过 Capcat 点击验证。

| 原因码 | 触发条件 |
| --- | --- |
| `new_account` | 账号注册不足 10 分钟 |
| `user_rate_1m` | 该用户 60 秒内已发 ≥ 2 条（下一条是第 3 条起） |
| `user_rate_10m` | 该用户 10 分钟内已发 ≥ 6 条 |
| `ip_rate_10m` | 同一 IP 10 分钟内已发 ≥ 6 条 |
| `duplicate_content` | 该用户 10 分钟内发过相同内容（忽略大小写） |
| `too_many_links` | 内容里链接 ≥ 2 个（`https://`、`www.`、裸域名都算，邮箱不算） |
| `ad_like` | 命中广告 / 引流话术（加微信、兼职刷单、点击链接、扫码领取等） |
| `spam_pattern` | 同一字符连续重复 10 次及以上 |

阈值都在 `RISK_THRESHOLDS` 里，改完 `npm test` 会自动验证边界。IP 只存带密钥的 HMAC-SHA256，不存原文。

---

## 目录结构

```text
tink-auth/
├── api/
│   ├── auth/[...all].js      # Better Auth 全部接口（toNodeHandler）
│   ├── admin/                # 管理后台接口（me / stats、评论、用户）
│   ├── comments/index.js     # GET 列表 / POST 发表
│   ├── comments/[id].js      # DELETE 删除
│   └── config.js             # 公开配置
├── lib/
│   ├── auth.js               # Better Auth 配置（pg + Capcat 校验 + Cookie）
│   ├── comments.js           # 评论查询、风控统计、发表、删除
│   ├── risk.js               # 风控纯函数
│   ├── capcat.js             # Capcat 配置与服务端校验
│   ├── db.js                 # 共享 pg 连接池
│   ├── http.js               # CORS、JSON、错误处理
│   └── origins.js            # 地址 / 来源白名单
├── db/
│   ├── schema.sql            # 建表脚本（Neon 里执行这个）
│   └── better-auth.generated.sql
├── public/
│   ├── index.html            # 线上状态页：TinkerLog'Auth服务上班ing
│   ├── admin/index.html      # 管理后台单页（内联 CSS + JS，无外部依赖）
│   ├── assets/               # tink-auth.css / tink-auth.js / tink-auth-init.js
│   └── emoji/waline/         # bmoji + bilibili 表情原图和 info.json
├── dev/
│   ├── demo.html             # 仿博客演示页，只在 /__demo 提供
│   ├── demo.css
│   └── avatar.jpg
├── worker/
│   └── tink-auth-proxy.js    # Cloudflare Worker 反代源码
├── scripts/
│   ├── migrate.mjs           # npm run db:migrate
│   ├── gen-schema.mjs        # npm run gen:schema
│   ├── import-waline.mjs     # npm run import:waline
│   ├── admin-check.mjs       # npm run test:admin
│   ├── api-check.mjs         # npm run test:api
│   ├── ui-check.mjs          # npm run test:ui
│   └── cross-origin-check.mjs # npm run test:cors
├── test/risk.test.mjs
├── dev-server.mjs            # 本地预览服务器（PGlite + 模拟 Capcat + /__demo）
├── vercel.json
├── package.json
└── .env.example
```

## 安全与已知限制

- 密码由 Better Auth 哈希后存 `account.password`，数据库里没有明文；接口从不返回密码字段。
- 评论和注册登录的写操作都校验 Origin 白名单；Cookie 为 HttpOnly + SameSite=Lax，生产环境 Secure。
- 没有邮箱验证：不需要发信，但也无法证明邮箱归属，所以暂时不要在这个账号体系上开放“凭邮箱找回密码”这类功能；以后要做再加邮件验证。
- 评论删除是硬删除，删主楼会级联删回复；没有回收站 / 管理员后台。站长要删别人的评论目前只能进 Neon SQL Editor。
- 生产环境未配置 `CAPCAT_AUTH_SITE_KEY` / `CAPCAT_AUTH_SECRET` 时，账号接口会直接报配置错误，不会悄悄跳过验证码；评论缺 token 或校验失败会被拒绝。
- Better Auth 的内置限流是每实例内存级的，Serverless 多实例下不是严格全局限流；评论风控主要靠数据库统计。
- 生产环境 `public/` 只有状态页、TinkAuth 组件文件和本地化的 B 站表情资源；仿博客文章页只在 `dev/` 下，由本地开发服务器通过 `/__demo` 提供，不会部署到 Vercel。旧 Waline 评论里已删除的广告占位、spam 和点赞/置顶/个人网址不迁移，原始导出 JSON 请自行保留备份。
