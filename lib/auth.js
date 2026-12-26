import { betterAuth } from "better-auth";
import { captcha } from "better-auth/plugins";
import { pool } from "./db.js";
import { getAllowedOrigins, getApiBaseUrl, isProduction } from "./origins.js";
import { getTurnstileConfig } from "./turnstile.js";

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

const turnstile = getTurnstileConfig();
if (production && (!turnstile.siteKey || !turnstile.secretKey)) {
  throw new Error("生产环境必须配置 TURNSTILE_SITE_KEY 和 TURNSTILE_SECRET_KEY。");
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

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },

  user: {
    changeEmail: { enabled: false },
    deleteUser: { enabled: false },
  },

  plugins: [
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: turnstile.secretKey || "missing-turnstile-secret",
      siteVerifyURLOverride: turnstile.verifyUrl,
      // 只有注册和登录强制过人机验证；评论的风控校验在评论接口里单独做。
      endpoints: ["/sign-in/email", "/sign-up/email"],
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
