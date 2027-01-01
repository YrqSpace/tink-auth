// BlogsClub（博客俱乐部）OAuth 统一登录。
// 文档：https://www.blogsclub.org/platform.html 「接入指南」
// 授权页 /Oauth/Login，服务端用 AppID + AppKey + code 换 access_token，
// 再取博主信息。token 和 userinfo 都返回顶层 status:200，和标准 OAuth 略有不同。

export const BLOGSCLUB_PROVIDER_ID = "blogsclub";
export const BLOGSCLUB_AUTHORIZE_URL = "https://www.blogsclub.org/Oauth/Login";
export const BLOGSCLUB_TOKEN_URL = "https://www.blogsclub.org/Oauth/getOauthData?action=token";
export const BLOGSCLUB_USERINFO_URL = "https://www.blogsclub.org/Oauth/getOauthData?action=userinfo";
const BLOGSCLUB_TIMEOUT_MS = 15000;

export function getBlogsclubConfig() {
  const clientId = String(process.env.BLOGSCLUB_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.BLOGSCLUB_CLIENT_SECRET || "").trim();
  return {
    enabled: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

function splitScopes(value, fallback = ["basic", "email"]) {
  const scopes = String(value || "")
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return scopes.length ? scopes : fallback;
}

async function readProviderJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function checkProviderPayload(response, payload, action) {
  const status = Number(payload?.status);
  if (!response.ok || status !== 200) {
    const reason = String(payload?.msg || payload?.message || `HTTP ${response.status}`).slice(0, 200);
    throw new Error(`BlogsClub ${action} failed: ${reason}`);
  }
  return payload;
}

/**
 * 构造 Better Auth genericOAuth 的 provider 配置，便于单测里注入假 fetch。
 * @param {{clientId: string, clientSecret: string}} config
 * @param {{redirectURI?: string, fetchImpl?: typeof fetch}} options
 */
export function buildBlogsclubProvider(config, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const redirectURI = options.redirectURI || "";
  return {
    providerId: BLOGSCLUB_PROVIDER_ID,
    name: "BlogsClub",
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    authorizationUrl: BLOGSCLUB_AUTHORIZE_URL,
    tokenUrl: BLOGSCLUB_TOKEN_URL,
    userInfoUrl: BLOGSCLUB_USERINFO_URL,
    // Better Auth 用空格拼接 scopes，但 BlogsClub 文档要求 scope=basic,email。
    scopes: ["basic,email"],
    responseType: "code",
    // BlogsClub 的授权页和换令牌接口都没有 PKCE 参数，关闭后走标准 state 校验。
    pkce: false,
    authentication: "post",
    ...(redirectURI ? { redirectURI } : {}),
    // openid 是博主在 BlogsClub 的唯一数字 ID，作为本站 OAuth 账号的稳定 subject。
    accountSubject: ({ profile }) => String(profile.id ?? profile.openid ?? ""),
    async getToken({ code, redirectURI: callbackURI }) {
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code: String(code || ""),
        redirect_uri: String(callbackURI || redirectURI || ""),
        client_id: config.clientId,
        client_secret: config.clientSecret,
      });
      const response = await fetchImpl(BLOGSCLUB_TOKEN_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
        signal: AbortSignal.timeout(BLOGSCLUB_TIMEOUT_MS),
      });
      const payload = checkProviderPayload(response, await readProviderJson(response), "token exchange");
      if (!payload.access_token) throw new Error("BlogsClub token exchange failed: missing access_token");
      const expiresIn = Number(payload.expires_in) || 604800;
      const refreshExpiresIn = Number(payload.refresh_expires_in) || 2592000;
      const now = Date.now();
      return {
        tokenType: String(payload.token_type || "Bearer"),
        accessToken: String(payload.access_token),
        refreshToken: payload.refresh_token ? String(payload.refresh_token) : undefined,
        accessTokenExpiresAt: new Date(now + expiresIn * 1000),
        refreshTokenExpiresAt: payload.refresh_token ? new Date(now + refreshExpiresIn * 1000) : undefined,
        scopes: splitScopes(payload.scope),
        raw: payload,
      };
    },
    async getUserInfo(tokens) {
      if (!tokens?.accessToken) throw new Error("BlogsClub userinfo failed: missing access token");
      const url = new URL(BLOGSCLUB_USERINFO_URL);
      url.searchParams.set("access_token", tokens.accessToken);
      const response = await fetchImpl(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(BLOGSCLUB_TIMEOUT_MS),
      });
      const payload = checkProviderPayload(response, await readProviderJson(response), "userinfo");
      const data = payload.data;
      const openid = String(data?.openid || "").trim();
      if (!openid) throw new Error("BlogsClub userinfo failed: missing openid");
      const email = String(data.email || "").trim().toLowerCase();
      const avatar = String(data.blogger_avatar || "").trim();
      const blogName = String(data.blog_name || "").trim();
      const blogUrl = String(data.blog_url || "").trim();
      return {
        id: openid,
        sub: openid,
        openid,
        name: blogName || "BlogsClub 用户",
        email: email || undefined,
        image: avatar || undefined,
        emailVerified: Boolean(email),
        blogName,
        blogUrl,
        verified: Number(data.verified) === 1,
      };
    },
    mapProfileToUser(profile) {
      return {
        name: String(profile.name || "BlogsClub 用户").slice(0, 80),
        email: profile.email || undefined,
        image: profile.image || undefined,
        emailVerified: Boolean(profile.email && profile.emailVerified),
      };
    },
  };
}
