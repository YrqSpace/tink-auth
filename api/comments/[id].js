import {
  applyCors,
  assertAllowedOrigin,
  finishPreflight,
  handleError,
  sendJson,
} from "../../lib/http.js";
import { deleteComment, getSession } from "../../lib/comments.js";

export default async function handler(req, res) {
  try {
    applyCors(req, res);
    if (finishPreflight(req, res)) return;

    if (req.method !== "DELETE") {
      res.setHeader("Allow", "DELETE, OPTIONS");
      sendJson(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "不支持的请求方法" });
      return;
    }

    assertAllowedOrigin(req);

    let id = req.query?.id;
    if (Array.isArray(id)) id = id[0];
    if (!id) {
      const pathname = new URL(req.url, "http://localhost").pathname;
      id = decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "");
    }

    const session = await getSession(req);
    const result = await deleteComment({ session, id: String(id) });
    sendJson(res, 200, { ok: true, ...result });
  } catch (error) {
    handleError(res, error);
  }
}
