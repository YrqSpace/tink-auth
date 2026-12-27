import { getAllowedOrigins } from "./origins.js";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function applyCors(req, res) {
  const origin = req.headers?.origin;
  if (origin && getAllowedOrigins().includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-captcha-response, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

export function finishPreflight(req, res) {
  if (req.method !== "OPTIONS") return false;
  applyCors(req, res);
  res.statusCode = 204;
  res.end();
  return true;
}

/** 写操作只接受白名单来源；没有 Origin 的请求（curl、服务端调用）放行 */
export function assertAllowedOrigin(req) {
  const origin = req.headers?.origin;
  if (!origin) return;
  if (!getAllowedOrigins().includes(origin)) {
    throw new ApiError(403, "ORIGIN_NOT_ALLOWED", "该来源不允许调用此接口");
  }
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(body);
}

export function handleError(res, error) {
  if (error instanceof ApiError) {
    sendJson(res, error.status, { ok: false, code: error.code, message: error.message });
    return;
  }
  console.error("[api] unhandled error:", error);
  sendJson(res, 500, { ok: false, code: "INTERNAL_ERROR", message: "服务器开小差了，请稍后再试" });
}

export async function readJsonBody(req, { limit = 64 * 1024 } = {}) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
    const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body);
    if (!raw.trim()) return {};
    try {
      return JSON.parse(raw);
    } catch {
      throw new ApiError(400, "INVALID_JSON", "请求格式不正确");
    }
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new ApiError(413, "PAYLOAD_TOO_LARGE", "请求内容过大");
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, "INVALID_JSON", "请求格式不正确");
  }
}

export function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  let ip = "";
  if (typeof forwarded === "string" && forwarded.length > 0) {
    ip = forwarded.split(",")[0].trim();
  } else if (req.headers?.["x-real-ip"]) {
    ip = String(req.headers["x-real-ip"]).trim();
  } else {
    ip = req.socket?.remoteAddress || "";
  }
  return ip.replace(/^::ffff:/, "");
}
