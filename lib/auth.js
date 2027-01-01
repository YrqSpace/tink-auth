import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { captcha, genericOAuth } from "better-auth/plugins";
import { pool } from "./db.js";
import { getGithubConfig } from "./github.js";
import { buildBlogsclubProvider, getBlogsclubConfig } from "./blogsclub.js";
import { getMicrosoftConfig } from "./microsoft.js";
import { getAllowedOrigins, getApiBaseUrl, isProduction } from "./origins.js";
import { getCapcatConfig } from "./capcat.js";

const production = isProduction();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "缺少 DATABASE_URL：请在 .env（本地）或 Vercel 环境变量里填入 Neon 的 Pooled connection string。",
  );
}

const secret =
  process.env.BETTER_AUTH_SECRET ||
  process.env.SESSION_SECRET ||
  (production ? "" : "tink-auth-local-dev-secret-0123456789abcdef");

if (!secret || secret.length < 32) {
  throw new Error("缺少 SESSION_SECRET（或 BETTER_AUTH_SECRET），长度至少 32 个字符。");
}

const baseURL = getApiBaseUrl();
export const trustedOrigins = getAllowedOrigins();

// 生产环境在 tink.kz.ci / *.tink.kz.ci 上默认把 cookie 挂到 .tink.kz.ci，
// 让 api.tink.kz.ci 写入的登录态能被 tink.kz.ci 上的博客页面和以后新增的子域服务共用。
// 如果换了别的域名、或临时用 vercel.app 调试，可用 COOKIE_DOMAIN 显式覆盖；
// 非 tink.kz.ci 的域名默认不开启跨子域，只做普通同域 cookie。
let baseHost = "";
try {
  baseHost = new URL(baseURL).hostname;
} catch {
  baseHost = "";
}
const defaultCookieDomain =
  baseHost === "tink.kz.ci" || baseHost.endsWith(".tink.kz.ci") ? ".tink.kz.ci" : "";
const cookieDomain =
  process.env.COOKIE_DOMAIN !== undefined
    ? process.env.COOKIE_DOMAIN.trim()
    : production
      ? defaultCookieDomain
      : "";

const capcat = getCapcatConfig();
const github = getGithubConfig();
const blogsclub = getBlogsclubConfig();
const microsoft = getMicrosoftConfig();
const socialProviders = {};
if (github.enabled) {
  socialProviders.github = {
    clientId: github.clientId,
    clientSecret: github.clientSecret,
  };
}
if (microsoft.enabled) {
  socialProviders.microsoft = {
    clientId: microsoft.clientId,
    clientSecret: microsoft.clientSecret,
    tenantId: microsoft.tenantId,
  };
}
if (production && (!capcat.auth.siteKey || !capcat.auth.secret)) {
  throw new Error("生产环境必须配置 CAPCAT_AUTH_SITE_KEY 和 CAPCAT_AUTH_SECRET。");
}

export const auth = betterAuth({
  appName: "Tinkerlog",
  database: pool,
  secret,
  baseURL,
  basePath: "/api/auth",
  trustedOrigins,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    autoSignIn: true,
  },

  socialProviders,

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },

  user: {
    changeEmail: { enabled: false },
    deleteUser: { enabled: false },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // 登录前检查封禁状态；放在事务外查询，本地 PGlite 单连接也不会卡住
      if (ctx.path !== "/sign-in/email") return;
      const email = String(ctx.body?.email || "").trim().toLowerCase();
      if (!email) return;
      const { rows } = await pool.query(
        'SELECT banned, ban_reason FROM "user" WHERE lower(email) = $1',
        [email],
      );
      if (rows[0]?.banned) {
        throw new APIError("FORBIDDEN", {
          message: rows[0].ban_reason ? `账号已被封禁：${rows[0].ban_reason}` : "账号已被封禁",
        });
      }
    }),
  },

  plugins: [
    ...(blogsclub.enabled
      ? [
          genericOAuth({
            config: [
              buildBlogsclubProvider(blogsclub, {
                redirectURI: `${baseURL}/api/auth/callback/blogsclub`,
              }),
            ],
          }),
        ]
      : []),
    captcha({
      // Capcat 的 /siteverify 与 reCAPTCHA 兼容；这里用 google-recaptcha 处理器，
      // 只把校验地址覆盖为 Capcat 的图形题站点。
      provider: "google-recaptcha",
      secretKey: capcat.auth.secret || "missing-capcat-secret",
      siteVerifyURLOverride: capcat.authVerifyUrl || "http://127.0.0.1:1/siteverify",
      // 邮箱登录、注册、GitHub 登录都必须先过图形验证；评论的校验在评论接口单独做。
      endpoints: ["/sign-in/email", "/sign-up/email", "/sign-in/social"],
    }),
  ],

  advanced: {
    cookiePrefix: "tink",
    useSecureCookies: production,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: production,
      path: "/",
    },
    ...(cookieDomain
      ? { crossSubDomainCookies: { enabled: true, domain: cookieDomain } }
      : {}),
  },
});
