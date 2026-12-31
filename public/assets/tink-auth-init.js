// Solitude / Swup 自动初始化脚本
// - 首次进入页面时挂载登录区与评论区
// - Swup 无刷新跳转后（pjax:complete）重新挂载新页面里的节点
// - 本地开发（localhost / 127.0.0.1）自动连本机 tink-auth 预览服务
import { initTinkAuth } from "./tink-auth.js?v=22";
import { initTinkAiChat } from "./tink-ai.js?v=2";

function resolveApiBase() {
  if (typeof window.TINK_AUTH_API_BASE === "string" && window.TINK_AUTH_API_BASE) {
    return window.TINK_AUTH_API_BASE;
  }
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return `http://${host}:3000`;
  }
  return "https://api.tink.kz.ci";
}

let running = false;
let pending = false;

async function boot() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  try {
    const apiBase = resolveApiBase();
    const navMount = document.querySelector("[data-tink-auth-user]");
    const commentsMount = document.querySelector("[data-tink-comments]");
    if (navMount || commentsMount) {
      await initTinkAuth({
        apiBase,
        navMount,
        commentsMount,
        page: commentsMount?.dataset.page || window.location.pathname,
      });
    }
    await initTinkAiChat({ apiBase });
  } catch (error) {
    console.error("[tink-auth] init failed", error);
  } finally {
    running = false;
    if (pending) {
      pending = false;
      queueMicrotask(() => void boot());
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void boot(), { once: true });
} else {
  void boot();
}

document.addEventListener("pjax:complete", () => void boot());
