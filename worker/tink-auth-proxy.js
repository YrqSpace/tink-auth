// Cloudflare Worker：tink-auth-proxy
// 把 https://api.tink.kz.ci/* 反向代理到 Vercel 生产别名。
// 仅放行 /api/*、/admin 管理后台和根路径状态页，其余路径返回 404。

const UPSTREAM = "https://tink-auth-kappa.vercel.app";
const ORIGIN = "https://api.tink.kz.ci";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith("/api/");
    const isStatusPage = url.pathname === "/" || url.pathname === "/index.html";
    const isAdminPage = url.pathname === "/admin" || url.pathname === "/admin/index.html" || url.pathname.startsWith("/admin/");

    if (!isApi && !isStatusPage && !isAdminPage) {
      return new Response(
        JSON.stringify({ ok: false, code: "NOT_FOUND", message: "API only" }),
        {
          status: 404,
          headers: { "content-type": "application/json; charset=utf-8" },
        },
      );
    }

    const target = new URL(url.pathname + url.search, UPSTREAM);
    const upstreamRequest = new Request(target.toString(), request);
    const response = await fetch(upstreamRequest, { redirect: "manual" });

    // 上游如果返回指向 vercel.app 的跳转，改写成 api.tink.kz.ci
    const location = response.headers.get("location");
    if (location && location.startsWith(UPSTREAM)) {
      const headers = new Headers(response.headers);
      headers.set("location", ORIGIN + location.slice(UPSTREAM.length));
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
