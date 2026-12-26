import {
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  handleError,
  readJsonBody,
  sendJson,
} from "../../lib/http.js";
import { createComment, getSession, listComments } from "../../lib/comments.js";

function queryValue(req, name) {
  const fromVercel = req.query?.[name];
  const raw = Array.isArray(fromVercel) ? fromVercel[0] : fromVercel;
  if (raw !== undefined && raw !== null) return String(raw);
  try {
    return new URL(req.url, "http://localhost").searchParams.get(name) ?? undefined;
  } catch {
    return undefined;
  }
}

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;

    if (req.method === "GET") {
      const session = await getSession(req);
      const items = await listComments({
        page: queryValue(req, "page") ?? "/",
        viewerId: session?.user?.id || null,
        limit: queryValue(req, "limit"),
      });
      sendJson(res, 200, { ok: true, items });
      return;
    }

    if (req.method === "POST") {
      assertAllowedOrigin(req);
      req.body = await readJsonBody(req);
      const session = await getSession(req);
      const result = await createComment({ req, session });
      sendJson(res, 201, {
        ok: true,
        comment: result.comment,
        captchaVerified: result.captchaVerified,
      });
      return;
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
  } catch (error) {
    handleError(res, error);
  }
}
