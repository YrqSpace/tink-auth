// 站点地址、CORS 白名单等共享配置

export function isProduction() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

export function stripTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

export function getApiBaseUrl() {
  const raw =
    process.env.BETTER_AUTH_URL ||
    process.env.API_BASE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    `http://localhost:${process.env.PORT || 3000}`;
  return stripTrailingSlash(raw);
}

export function getSiteUrl() {
  return stripTrailingSlash(process.env.SITE_URL || "https://tink.kz.ci");
}

function toOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

/** 允许携带 cookie 跨域调用 API 的前端来源（Origin） */
export function getAllowedOrigins() {
  const production = isProduction();
  const extra = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => toOrigin(item.trim()))
    .filter(Boolean);
  const dev = production
    ? []
    : [
        "http://localhost:1313",
        "http://127.0.0.1:1313",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
      ];
  return [...new Set([toOrigin(getApiBaseUrl()), toOrigin(getSiteUrl()), ...extra, ...dev].filter(Boolean))];
}
