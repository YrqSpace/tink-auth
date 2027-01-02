/* =========================================================
   TinkAuth 前端组件（原生 ES Module，无构建依赖）
   - 导航栏登录态：initTinkAuth({ navMount })
   - 评论区：initTinkAuth({ commentsMount, page })
   - 账号接口：Better Auth（/api/auth/*）
   - 评论接口：/api/comments
   ========================================================= */

const state = {
  inited: false,
  apiBase: "",
  authBase: "/api/auth",
  commentsBase: "/api/comments",
  emojiBase: "/emoji/waline",
  config: null,
  fatalError: null,
  user: null,
  authReady: false,
  sessionCheckedAt: 0,
  page: "/",
  comments: [],
  commentsLoading: false,
  commentsError: null,
  draft: "",
  replyTo: null,
  pendingReplyId: null,
  authActionPending: false,
  submitting: false,
  captchaPending: false,
  commentCaptcha: null,
  emojiPanelOpen: false,
  emojiData: null,
  modalOpen: false,
  modalMode: "login",
  authSubmitting: false,
  socialLoginProvider: "",
  authCaptcha: null,
  profileOpen: false,
  profileImage: "",
  profileSaving: false,
  listenersBound: false,
  toastTimer: null,
  toastHideTimer: null,
  elements: { nav: null, comments: null, modal: null, profileModal: null, toast: null },
};

const ICONS = {
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>',
  github: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.18c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.78 1.2 1.78 1.2 1.03 1.78 2.71 1.27 3.37.97.1-.75.4-1.27.73-1.56-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.29 1.2-3.1-.12-.29-.52-1.47.11-3.06 0 0 .98-.31 3.2 1.18a11.1 11.1 0 0 1 5.82 0c2.22-1.49 3.2-1.18 3.2-1.18.63 1.59.23 2.77.11 3.06.75.81 1.2 1.84 1.2 3.1 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.68.8.56A11.52 11.52 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>',
  blogsclub: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#1f5aa6"/><path d="M6.7 5.3h5c2.7 0 4.4 1.1 4.4 3.2 0 1.3-.7 2.3-1.9 2.8 1.6.4 2.6 1.5 2.6 3.3 0 2.4-1.9 3.7-4.9 3.7H6.7V5.3zm2.9 2.5v3h1.8c1 0 1.7-.5 1.7-1.5s-.7-1.5-1.7-1.5H9.6zm0 5.1v3.3h2.1c1.2 0 1.9-.6 1.9-1.6s-.7-1.7-1.9-1.7H9.6z" fill="#fff"/></svg>',
  microsoft: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="9.2" height="9.2" fill="#f25022"/><rect x="12.8" y="2" width="9.2" height="9.2" fill="#7fba00"/><rect x="2" y="12.8" width="9.2" height="9.2" fill="#00a4ef"/><rect x="12.8" y="12.8" width="9.2" height="9.2" fill="#ffb900"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.9M6.4 7.6A16.6 16.6 0 0 0 2.5 12s3.5 6 9.5 6c1.2 0 2.3-.2 3.3-.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.3-4.1-.9L3 21l1.4-5.1A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>',
  whale:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#4f8ef7"/><path d="M9 26.5c2.6-7.6 12.5-10.6 19.3-6.8 2 1.1 3.6 2.6 4.8 4.4l4.4-3.2c1.1 2.7 1.1 5.8.1 8.6-3.7 6.8-12.4 9.6-20.2 6.9-4-1.4-7.1-4.3-8.4-7.8 3.6.9 6.9.8 9.9-.8-3.8-.1-7-1.2-9.9-3.1z" fill="#fff" opacity=".95"/><circle cx="22" cy="24.2" r="1.7" fill="#3b6ff0"/><path d="M28 17.2c1.5-2.2 3.6-3.4 6-3.5-.6 2.2-1.5 4-3 5.4" fill="#fff" opacity=".9"/></svg>',
  whaleEmpty:
    '<svg viewBox="0 0 120 80" fill="none" aria-hidden="true"><path d="M14 46c5-16 24-24 40-19 6 2 11 6 15 12l10-7c2 6 2 13 0 19-8 16-29 23-46 17-9-3-16-9-19-17 8 2 15 1 21-2-8 0-15-1-21-3z" fill="var(--tk-primary)" opacity=".16" stroke="var(--tk-primary)" stroke-width="2.2" stroke-linejoin="round"/><circle cx="36" cy="39" r="2.4" fill="var(--tk-primary)"/><path d="M52 30c4-6 9-9 15-9" stroke="var(--tk-primary)" stroke-width="2.2" stroke-linecap="round" opacity=".7"/><circle cx="78" cy="24" r="3" fill="var(--tk-primary)" opacity=".35"/><circle cx="88" cy="13" r="2" fill="var(--tk-primary)" opacity=".25"/></svg>',
};

/* ---------- 小工具 ---------- */

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

function stripTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function joinUrl(base, path) {
  return `${stripTrailingSlash(base || state.apiBase)}${path}`;
}

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function hashHue(value) {
  let hash = 0;
  for (const char of String(value || "")) {
    hash = (hash * 31 + char.codePointAt(0)) % 360;
  }
  return (hash + 200) % 360;
}

function avatarImageUrl(url, extraClass = "") {
  if (typeof url !== "string" || !/^https:\/\/avatars\.githubusercontent\.com\//i.test(url)) {
    return url;
  }
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("s", extraClass.includes("tk-avatar-xl") ? "192" : "96");
    return parsed.toString();
  } catch {
    return url;
  }
}

function avatarHtml(user, extraClass = "") {
  const name = user?.name || "?";
  const initial = Array.from(name.trim())[0] || "?";
  const hue = hashHue(`${name}${user?.id || ""}`);
  const cls = `tk-avatar ${extraClass}`.trim();
  if (user?.id === "ai-assistant") {
    return `<span class="${cls} tk-avatar-ai" aria-hidden="true">${ICONS.whale}</span>`;
  }
  if (user?.image) {
    const image = avatarImageUrl(user.image, extraClass);
    return `<span class="${cls}" style="--tk-avatar-hue:${hue}"><img src="${escapeHtml(image)}" alt="" loading="lazy"></span>`;
  }
  return `<span class="${cls}" style="--tk-avatar-hue:${hue}" aria-hidden="true">${escapeHtml(initial.toUpperCase())}</span>`;
}

/* ---------- 登录态缓存（先显示上次资料，再后台校验） ---------- */

const USER_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
const SESSION_REVALIDATE_MS = 60 * 1000;

function userDisplayKey(user) {
  if (!user) return "";
  return [user.id || "", user.name || "", user.email || "", user.image || ""].join("|");
}

function authRenderKey() {
  return `${state.authReady ? "ready" : "loading"}:${userDisplayKey(state.user)}`;
}

function userCacheKey() {
  return `tink-auth:user:${state.apiBase || "default"}`;
}

function normalizeCachedUser(user) {
  if (!user || typeof user.id !== "string" || !user.id || typeof user.name !== "string" || !user.name) {
    return null;
  }
  return {
    id: user.id,
    name: user.name,
    email: typeof user.email === "string" ? user.email : "",
    image: typeof user.image === "string" && user.image ? user.image : null,
  };
}

function readCachedUser() {
  try {
    const key = userCacheKey();
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    const savedAt = Number(cached?.savedAt || 0);
    if (!savedAt || Date.now() - savedAt > USER_CACHE_TTL) {
      window.localStorage.removeItem(key);
      return null;
    }
    const user = normalizeCachedUser(cached?.user);
    if (!user) {
      window.localStorage.removeItem(key);
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

function cacheUser(user) {
  try {
    const key = userCacheKey();
    const safeUser = normalizeCachedUser(user);
    if (!safeUser) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify({ user: safeUser, savedAt: Date.now() }));
  } catch {
    // 隐私模式、容量不足或旧浏览器禁用了 localStorage 时，退回正常网络加载。
  }
}

const MD_TOKEN_RE = /\u0000PH(\d+)\u0000/g;

function applyEmphasis(text) {
  return text
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/___([^_\n]+)___/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(?<![\w])__([^_\n]+)__(?![\w])/g, "<strong>$1</strong>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>")
    .replace(/(?<![\w])_([^_\n]+)_(?![\w])/g, "<em>$1</em>");
}

// 轻量 Markdown 渲染：只生成白名单标签，所有原始 HTML 先转义，链接只允许 http(s)。
export function formatContent(content) {
  let raw = String(content ?? "").replace(/\r\n?/g, "\n");
  if (!raw.trim()) return "";
  const placeholders = [];
  const hold = (html) => `\u0000PH${placeholders.push(html) - 1}\u0000`;
  const emojiBase = escapeHtml(state.emojiBase);
  const restore = (html) => {
    let output = html;
    for (let pass = 0; pass < 4 && output.includes("\u0000PH"); pass++) {
      output = output.replace(MD_TOKEN_RE, (_match, index) => placeholders[Number(index)] ?? "");
    }
    return output;
  };
  const linkHtml = (url, labelHtml) =>
    `<a href="${escapeHtml(url)}" target="_blank" rel="nofollow ugc noopener noreferrer">${labelHtml}</a>`;

  const renderInline = (line) => {
    let text = String(line ?? "");
    // Markdown 链接：[文字](https://...)
    text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_match, label, url) =>
      hold(linkHtml(url, applyEmphasis(escapeHtml(label)))),
    );
    // 行内代码：`code`（先保护，里面的内容不再解析 Markdown / 表情）
    text = text.replace(/`([^`\n]+)`/g, (_match, code) =>
      hold(`<code class="tk-inline-code">${escapeHtml(code)}</code>`),
    );
    // 白名单表情标记：[[emoji:bmoji/bmoji_smile_cry]] / [[emoji:bilibili/bb_cute]]
    text = text.replace(/\[\[emoji:(bmoji|bilibili)\/([a-z0-9_]+)\]\]/gi, (_match, pack, name) => {
      const safePack = pack.toLowerCase();
      const safeName = name.toLowerCase();
      return hold(
        `<img class="tk-emoji tk-emoji-${safePack}" src="${emojiBase}/${safePack}/${safeName}.png" alt="" loading="lazy" draggable="false">`,
      );
    });
    text = escapeHtml(text);
    // 自动识别裸链接
    text = text.replace(/(https?:\/\/[^\s<]+)/g, (match) => {
      let url = match;
      let trail = "";
      while (/[.,;:!?)\]}）】》，。；！？、]$/.test(url)) {
        trail = url.slice(-1) + trail;
        url = url.slice(0, -1);
      }
      if (!/^https?:\/\/[^/]+\.[^/]+/i.test(url)) return match;
      return hold(linkHtml(url, url)) + trail;
    });
    return restore(applyEmphasis(text).replace(/\n/g, "<br>"));
  };

  // 围栏代码块 ```lang ... ```
  raw = raw.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (_match, info, code) => {
    const lang = String(info).trim().split(/\s+/)[0].replace(/[^a-z0-9_+#-]/gi, "").toLowerCase();
    const cleanCode = String(code).replace(/^\n+|\n+$/g, "");
    const label = lang ? `<span class="tk-code-lang">${escapeHtml(lang)}</span>` : "";
    return `\n${hold(`<pre class="tk-code-block">${label}<code>${escapeHtml(cleanCode)}</code></pre>`)}\n`;
  });

  const isBlockStart = (line) => {
    const trimmed = line.trim();
    return (
      !trimmed ||
      /^\u0000PH\d+\u0000$/.test(trimmed) ||
      /^```/.test(trimmed) ||
      /^>\s?/.test(line.trimStart()) ||
      /^#{1,6}\s+/.test(trimmed) ||
      /^([-*_])(?:\s*\1){2,}\s*$/.test(trimmed) ||
      /^\s*[-*+]\s+/.test(line) ||
      /^\s*\d+[.)]\s+/.test(line)
    );
  };

  const lines = raw.split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (/^\u0000PH\d+\u0000$/.test(trimmed)) {
      blocks.push(trimmed);
      i++;
      continue;
    }
    // 没闭合的围栏代码块也按代码显示到结尾
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim().split(/\s+/)[0].replace(/[^a-z0-9_+#-]/gi, "").toLowerCase();
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        code.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const label = lang ? `<span class="tk-code-lang">${escapeHtml(lang)}</span>` : "";
      blocks.push(`<pre class="tk-code-block">${label}<code>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^>\s?/.test(line.trimStart())) {
      const parts = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trimStart())) {
        parts.push(renderInline(lines[i].trimStart().replace(/^>\s?/, "")));
        i++;
      }
      blocks.push(`<blockquote class="tk-md-quote">${parts.join("<br>")}</blockquote>`);
      continue;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push(
        `<div class="tk-md-heading tk-md-h${heading[1].length}">${renderInline(heading[2])}</div>`,
      );
      i++;
      continue;
    }
    if (/^([-*_])(?:\s*\1){2,}\s*$/.test(trimmed)) {
      blocks.push('<hr class="tk-md-hr">');
      i++;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*+]\s+/, ""))}</li>`);
        i++;
      }
      blocks.push(`<ul class="tk-md-list">${items.join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+[.)]\s+/, ""))}</li>`);
        i++;
      }
      blocks.push(`<ol class="tk-md-list tk-md-list-ordered">${items.join("")}</ol>`);
      continue;
    }
    const paragraph = [];
    while (i < lines.length && !isBlockStart(lines[i])) {
      paragraph.push(renderInline(lines[i]));
      i++;
    }
    blocks.push(`<p>${paragraph.join("<br>")}</p>`);
  }
  return restore(blocks.join("\n"));
}

function relativeTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diff = Date.now() - date.getTime();
  if (diff < 0 || diff < 60 * 1000) return "刚刚";
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("zh-CN", {
    ...(sameYear ? {} : { year: "numeric" }),
    month: "long",
    day: "numeric",
  });
}

function absoluteTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", { hour12: false });
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, { credentials: "include", ...options });
  const data = await readJson(response);
  return { response, data };
}

/* ---------- Toast ---------- */

function ensureToast() {
  if (state.elements.toast) return state.elements.toast;
  const toast = document.createElement("div");
  toast.className = "tk-toast";
  toast.hidden = true;
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  document.body.appendChild(toast);
  state.elements.toast = toast;
  return toast;
}

function showToast(message) {
  const toast = ensureToast();
  clearTimeout(state.toastTimer);
  clearTimeout(state.toastHideTimer);
  toast.textContent = message;
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add("is-show"));
  state.toastTimer = setTimeout(() => {
    toast.classList.remove("is-show");
    state.toastHideTimer = setTimeout(() => {
      if (!toast.classList.contains("is-show")) toast.hidden = true;
    }, 320);
  }, 2800);
}

function surfaceAuthRedirectError() {
  const params = new URLSearchParams(window.location.search);
  const error = params.get("error");
  if (!error) return;
  const description = params.get("error_description") || "";
  params.delete("error");
  params.delete("error_description");
  const query = params.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);

  const message = error === "access_denied"
    ? "已取消第三方授权"
    : error === "account_not_linked"
      ? "这个邮箱已经注册过，请先用邮箱和密码登录"
      : /email_not_found|email_is_missing/i.test(`${error} ${description}`)
        ? "第三方账号没有返回可用邮箱，请换一种方式登录"
        : "第三方登录没有完成，请再试一次";
  showToast(message);
}

/* ---------- Capcat 人机验证（真实 / 本地模拟） ---------- */

let capcatScriptPromise = null;

function loadCapcatScript() {
  if (customElements.get("cap-widget")) return Promise.resolve();
  if (!capcatScriptPromise) {
    capcatScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://capcat.ai/widget/cap.js";
      script.async = true;
      script.onload = () => {
        if (customElements.get("cap-widget")) resolve();
        else {
          capcatScriptPromise = null;
          reject(new Error("capcat widget missing"));
        }
      };
      script.onerror = () => {
        capcatScriptPromise = null;
        reject(new Error("script load failed"));
      };
      document.head.appendChild(script);
    });
  }
  return capcatScriptPromise;
}

class CaptchaBox {
  constructor(container, { siteKey, endpoint, mock, onToken }) {
    this.container = container;
    this.siteKey = siteKey;
    this.endpoint = endpoint || "";
    this.mock = Boolean(mock);
    this.onToken = onToken || (() => {});
    this.token = null;
    this.widget = null;
    this.destroyed = false;
    this.verifying = false;
    this.mockTimer = null;
    this.render();
  }

  render() {
    if (this.destroyed) return;
    this.container.innerHTML = "";
    this.widget = null;
    this.token = null;
    if (this.mock) {
      this.renderMock();
      return;
    }
    if (!this.siteKey) {
      this.showError("站点还没有配置 Capcat Site Key");
      return;
    }
    const holder = document.createElement("div");
    holder.className = "tk-captcha-real";
    this.container.appendChild(holder);
    loadCapcatScript()
      .then(() => {
        if (this.destroyed) return;
        try {
          const widget = document.createElement("cap-widget");
          widget.setAttribute(
            "data-cap-api-endpoint",
            this.endpoint || `https://api.capcat.ai/${encodeURIComponent(this.siteKey)}/`,
          );
          widget.setAttribute("data-cap-theme", document.documentElement.dataset.theme === "dark" ? "dark" : "light");
          widget.addEventListener("solve", (event) => {
            const token = event.detail?.token || null;
            this.token = token;
            this.onToken(token);
          });
          widget.addEventListener("reset", () => {
            this.token = null;
            this.onToken(null);
          });
          widget.addEventListener("error", (event) => {
            this.token = null;
            this.onToken(null);
            const detail = event.detail || {};
            console.warn("[capcat] captcha error", detail.code, detail.message);
            if (detail.category === "config") this.showError("人机验证配置有误，请稍后再试");
            else if (detail.code === "rate_limited") this.showError("操作太频繁了，稍等一会儿再试");
            else if (detail.code === "instr_blocked" || detail.category === "environment") {
              this.showError("浏览器环境校验未通过，请点重试；不行换 Chrome、Edge 或 Safari，并临时关闭隐私/指纹类扩展");
            } else if (detail.code === "datacenter_blocked" || detail.category === "network") {
              this.showError("当前网络无法完成验证，请关闭 VPN 或代理后重试");
            }
            else this.showError("人机验证出了点问题，请重试");
          });
          holder.appendChild(widget);
          this.widget = widget;
        } catch {
          this.showError("人机验证加载失败，请重试");
        }
      })
      .catch(() => {
        if (!this.destroyed) this.showError("人机验证加载失败，请检查网络");
      });
  }

  showError(message) {
    if (this.destroyed) return;
    this.token = null;
    this.container.innerHTML = "";
    const box = document.createElement("div");
    box.className = "tk-captcha-error";
    const text = document.createElement("span");
    text.textContent = message;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "重试";
    retry.addEventListener("click", () => this.render());
    box.append(text, retry);
    this.container.appendChild(box);
  }

  renderMock() {
    this.container.innerHTML = `
      <div class="tk-captcha-mock">
        <button type="button" class="tk-captcha-mock-main">
          <span class="tk-captcha-check"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          <span class="tk-captcha-label">我是人类</span>
          <span class="tk-captcha-brand">CAPCAT<small>Capcat · 本地模拟</small></span>
        </button>
        <div class="tk-captcha-mock-foot"><span>本地预览，不联网</span><span>点击即可通过</span></div>
      </div>`;
    this.mockBox = this.container.querySelector(".tk-captcha-mock");
    this.mockBtn = this.container.querySelector(".tk-captcha-mock-main");
    this.mockLabel = this.container.querySelector(".tk-captcha-label");
    this.mockBtn.addEventListener("click", () => {
      if (this.token || this.verifying) return;
      this.verifying = true;
      this.mockBox.classList.add("is-verifying");
      this.mockLabel.textContent = "正在验证…";
      this.mockBtn.disabled = true;
      this.mockTimer = setTimeout(() => {
        this.verifying = false;
        if (this.destroyed) return;
        this.mockBox.classList.remove("is-verifying");
        this.mockBox.classList.add("is-verified");
        this.mockLabel.textContent = "验证成功";
        this.token = "local-dev-token";
        this.onToken(this.token);
      }, 650);
    });
  }

  reset() {
    this.token = null;
    this.onToken(null);
    if (this.destroyed) return;
    if (this.mock) {
      clearTimeout(this.mockTimer);
      this.verifying = false;
      this.render();
      return;
    }
    if (this.widget && typeof this.widget.reset === "function") {
      try {
        this.widget.reset();
        return;
      } catch {
        // ignore
      }
    }
    this.render();
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.mockTimer);
    this.widget = null;
    this.token = null;
    this.container.innerHTML = "";
  }
}

/* ---------- 弹窗里的错误文案 ---------- */

function mapAuthError(data, status) {
  const code = data?.code || "";
  const message = String(data?.message || "");
  const lower = message.toLowerCase();

  if (code.startsWith("USER_ALREADY_EXISTS") || lower.includes("already exists")) {
    return "这个邮箱已经注册过了，直接登录吧";
  }
  if (code === "INVALID_EMAIL_OR_PASSWORD" || lower.includes("invalid email or password")) {
    return "邮箱或密码不对，再检查一下";
  }
  if (code === "PASSWORD_TOO_SHORT" || lower.includes("password too short")) {
    return "密码至少需要 8 位";
  }
  if (code === "PASSWORD_TOO_LONG" || lower.includes("password too long")) {
    return "密码太长了";
  }
  if (code === "INVALID_EMAIL" || lower.includes("invalid email")) {
    return "邮箱格式不正确";
  }
  if (code === "MISSING_RESPONSE") return "请先完成人机验证";
  if (code === "VERIFICATION_FAILED" || lower.includes("captcha")) return "人机验证失败，请再试一次";
  if (status === 429) return "操作太频繁了，稍等一会儿再试";
  if (status >= 500) return "账号服务开小差了，请稍后再试";
  return message || `请求失败（${status}）`;
}

/* ---------- 导航栏 ---------- */

function renderNav() {
  const mount = state.elements.nav;
  if (!mount) return;
  mount.classList.add("tk-auth-slot");

  let renderKey;
  let html;
  if (!state.authReady) {
    renderKey = "loading";
    html = '<span class="tk-user-skeleton" aria-hidden="true"></span>';
  } else if (state.user) {
    renderKey = `user:${userDisplayKey(state.user)}`;
    html = `<div class="tk-user" tabindex="0" aria-label="账号菜单" title="${escapeHtml(state.user.name)}">
      ${avatarHtml(state.user, "tk-avatar-sm")}
      <div class="tk-user-menu">
        <span class="tk-user-name" title="${escapeHtml(state.user.email || state.user.name)}">${escapeHtml(state.user.name)}</span>
        <button type="button" class="tk-text-btn" data-tk-action="open-profile" title="修改头像和昵称">设置</button>
        <button type="button" class="tk-text-btn" data-tk-action="logout">退出</button>
      </div>
    </div>`;
  } else {
    renderKey = "guest";
    html = `<button type="button" class="tk-login-btn" data-tk-action="open-login">${ICONS.user}<span>登录</span></button>`;
  }

  if (mount._tkAuthRenderKey === renderKey) return;
  mount._tkAuthRenderKey = renderKey;
  mount.innerHTML = html;
}

/* ---------- 登录 / 注册弹窗 ---------- */

function ensureModal() {
  if (state.elements.modal) return state.elements.modal;
  const modal = document.createElement("div");
  modal.className = "tk-modal";
  modal.hidden = true;
  modal.dataset.mode = "login";
  modal.innerHTML = `
    <div class="tk-modal-backdrop" data-tk-modal-close></div>
    <div class="tk-modal-card" role="dialog" aria-modal="true" aria-labelledby="tk-modal-title" aria-describedby="tk-modal-sub">
      <button type="button" class="tk-modal-close" data-tk-modal-close aria-label="关闭登录弹窗">${ICONS.close}</button>
      <div class="tk-modal-brand"><span class="tk-brand-mark">${ICONS.whale}</span><span>Tinkerlog 统一账号</span></div>
      <h3 class="tk-modal-title" id="tk-modal-title" data-tk-modal-title>欢迎回来</h3>
      <p class="tk-modal-sub" id="tk-modal-sub" data-tk-modal-sub>登录一次，方便全站</p>
      <div class="tk-tabs" role="tablist" aria-label="登录或注册">
        <span class="tk-tab-indicator" aria-hidden="true"></span>
        <button type="button" class="tk-tab is-active" role="tab" aria-selected="true" data-tk-tab="login">登录</button>
        <button type="button" class="tk-tab" role="tab" aria-selected="false" data-tk-tab="register">注册</button>
      </div>
      <form class="tk-form" data-tk-form novalidate>
        <div class="tk-field tk-field-name">
          <label for="tk-name">昵称</label>
          <input id="tk-name" name="name" type="text" maxlength="24" autocomplete="nickname" placeholder="评论里显示的名字">
        </div>
        <div class="tk-field">
          <label for="tk-email">邮箱</label>
          <input id="tk-email" name="email" type="email" inputmode="email" autocomplete="email" spellcheck="false" placeholder="you@example.com">
        </div>
        <div class="tk-field">
          <label for="tk-password">密码</label>
          <div class="tk-password-wrap">
            <input id="tk-password" name="password" type="password" autocomplete="current-password" placeholder="输入密码">
            <button type="button" class="tk-eye" data-tk-action="toggle-password" aria-label="显示密码">${ICONS.eye}</button>
          </div>
        </div>
        <div class="tk-form-error" data-tk-form-error role="alert" hidden></div>
        <div class="tk-captcha" data-tk-auth-captcha></div>
        <button type="submit" class="tk-btn tk-btn-primary tk-submit" data-tk-submit><span data-tk-submit-label>登录</span></button>
      </form>
      <div class="tk-social-login" data-tk-social-login hidden>
        <div class="tk-divider"><span>或</span></div>
        <div class="tk-social-buttons">
          <button type="button" class="tk-btn tk-github-btn" data-tk-action="social-login" data-tk-social-provider="github"><span class="tk-github-icon">${ICONS.github}</span><span data-tk-social-label data-tk-provider="github">使用 GitHub 登录</span></button>
          <button type="button" class="tk-btn tk-github-btn" data-tk-action="social-login" data-tk-social-provider="microsoft"><span class="tk-github-icon">${ICONS.microsoft}</span><span data-tk-social-label data-tk-provider="microsoft">使用 Microsoft 登录</span></button>
          <button type="button" class="tk-btn tk-github-btn" data-tk-action="social-login" data-tk-social-provider="blogsclub"><span class="tk-github-icon">${ICONS.blogsclub}</span><span data-tk-social-label data-tk-provider="blogsclub">使用 BlogsClub 登录</span></button>
        </div>
      </div>
      <p class="tk-modal-foot">不发送邮件验证码。登录状态由本站统一账号系统保存，仅用于登录与评论。</p>
    </div>`;
  document.body.appendChild(modal);
  state.elements.modal = modal;

  modal.addEventListener("click", onModalClick);
  modal.addEventListener("submit", onAuthSubmit);
  modal.addEventListener("input", (event) => {
    if (event.target.closest("[data-tk-form]")) hideFormError();
  });
  return modal;
}

function updateModalModeUI() {
  const modal = state.elements.modal;
  if (!modal) return;
  const isRegister = state.modalMode === "register";
  modal.dataset.mode = state.modalMode;
  modal.querySelectorAll("[data-tk-tab]").forEach((tab) => {
    const active = tab.dataset.tkTab === state.modalMode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });
  modal.querySelector("[data-tk-modal-title]").textContent = isRegister ? "创建你的账号" : "欢迎回来";
  modal.querySelector("[data-tk-modal-sub]").textContent = isRegister
    ? "注册后自动登录。同一个账号，评论区和其他接入的服务都能用。"
     : "登录一次，方便全站";
  modal.querySelector("[data-tk-submit-label]").textContent = isRegister ? "注册并登录" : "登录";
  const password = modal.querySelector('input[name="password"]');
  password.placeholder = isRegister ? "设置密码，至少 8 位" : "输入密码";
  password.autocomplete = isRegister ? "new-password" : "current-password";
  password.type = "password";
  const eye = modal.querySelector(".tk-eye");
  if (eye) {
    eye.innerHTML = ICONS.eye;
    eye.setAttribute("aria-label", "显示密码");
  }
  const social = modal.querySelector("[data-tk-social-login]");
  const githubEnabled = Boolean(state.config?.githubEnabled);
  const microsoftEnabled = Boolean(state.config?.microsoftEnabled);
  const blogsclubEnabled = Boolean(state.config?.blogsclubEnabled);
  if (social) social.hidden = !githubEnabled && !microsoftEnabled && !blogsclubEnabled;
  const githubButton = modal.querySelector('[data-tk-social-provider="github"]');
  if (githubButton) githubButton.hidden = !githubEnabled;
  const microsoftButton = modal.querySelector('[data-tk-social-provider="microsoft"]');
  if (microsoftButton) microsoftButton.hidden = !microsoftEnabled;
  const blogsclubButton = modal.querySelector('[data-tk-social-provider="blogsclub"]');
  if (blogsclubButton) blogsclubButton.hidden = !blogsclubEnabled;
}

function resetAuthCaptcha() {
  const modal = state.elements.modal;
  if (!modal) return;
  if (state.authCaptcha) {
    state.authCaptcha.destroy();
    state.authCaptcha = null;
  }
  const box = modal.querySelector("[data-tk-auth-captcha]");
  if (box) {
    box.innerHTML = "";
    state.authCaptcha = new CaptchaBox(box, {
      siteKey: state.config?.capcatAuthSiteKey || "",
      endpoint: state.config?.capcatAuthEndpoint || "",
      mock: state.config?.capcatMock,
      onToken: () => updateAuthActionState(),
    });
  }
  updateAuthActionState();
}

function updateAuthActionState() {
  const modal = state.elements.modal;
  if (!modal) return;
  const ready = Boolean(state.authCaptcha?.token);
  const busy = state.authSubmitting;
  const submit = modal.querySelector("[data-tk-submit]");
  if (submit) submit.disabled = busy || !ready;
  modal.querySelectorAll("[data-tk-social-provider]").forEach((button) => {
    const provider = button.dataset.tkSocialProvider;
    button.disabled = busy || !ready || !state.config?.[`${provider}Enabled`];
  });
}

function openAuthModal(mode = "login") {
  if (!state.config) {
    if (state.fatalError) {
      bootstrap();
      showToast("正在重新连接账号服务…");
    } else {
      showToast("账号服务还在加载，稍等一下");
    }
    return;
  }
  if (!["login", "register"].includes(mode)) mode = "login";
  const modal = ensureModal();
  state.modalOpen = true;
  state.modalMode = mode;
  state.authSubmitting = false;
  state.socialLoginProvider = "";
  clearTimeout(modal._hideTimer);
  modal.hidden = false;
  document.body.classList.add("tk-no-scroll");

  const form = modal.querySelector("[data-tk-form]");
  form.reset();
  hideFormError();
  updateModalModeUI();
  setAuthSubmitting(false);
  resetAuthCaptcha();

  requestAnimationFrame(() => {
    modal.classList.add("is-open");
    setTimeout(() => {
      if (!state.modalOpen) return;
      const first = modal.querySelector(state.modalMode === "register" ? 'input[name="name"]' : 'input[name="email"]');
      first?.focus();
    }, 180);
  });
}

function switchAuthMode(mode) {
  if (state.authSubmitting || mode === state.modalMode) return;
  state.modalMode = mode;
  const modal = state.elements.modal;
  hideFormError();
  updateModalModeUI();
  resetAuthCaptcha();
  const first = modal.querySelector(mode === "register" ? 'input[name="name"]' : 'input[name="email"]');
  first?.focus();
}

function closeAuthModal() {
  const modal = state.elements.modal;
  if (!modal || !state.modalOpen) return;
  state.modalOpen = false;
  state.authSubmitting = false;
  modal.classList.remove("is-open");
  document.body.classList.remove("tk-no-scroll");
  if (state.authCaptcha) {
    state.authCaptcha.destroy();
    state.authCaptcha = null;
  }
  clearTimeout(modal._hideTimer);
  modal._hideTimer = setTimeout(() => {
    if (!state.modalOpen) modal.hidden = true;
  }, 240);
}

function showFormError(message) {
  const modal = state.elements.modal;
  if (!modal) return;
  const box = modal.querySelector("[data-tk-form-error]");
  box.textContent = message;
  box.hidden = false;
}

function hideFormError() {
  const modal = state.elements.modal;
  if (!modal) return;
  const box = modal.querySelector("[data-tk-form-error]");
  if (box) {
    box.hidden = true;
    box.textContent = "";
  }
}

function setAuthSubmitting(busy) {
  const modal = state.elements.modal;
  if (!modal) return;
  const label = modal.querySelector("[data-tk-submit-label]");
  if (label) {
    if (busy) label.textContent = state.modalMode === "register" ? "正在注册…" : "正在登录…";
    else label.textContent = state.modalMode === "register" ? "注册并登录" : "登录";
  }
  modal.querySelectorAll("[data-tk-social-label]").forEach((label) => {
    const provider = label.dataset.tkProvider;
    const providerName = socialProviderName(provider);
    const leaving = busy && state.socialLoginProvider === provider;
    label.textContent = leaving ? `正在前往 ${providerName}…` : `使用 ${providerName} 登录`;
  });
  modal.querySelectorAll("input").forEach((input) => {
    input.disabled = busy;
  });
  updateAuthActionState();
}

function onModalClick(event) {
  if (event.target.closest("[data-tk-modal-close]")) {
    closeAuthModal();
    return;
  }
  const tab = event.target.closest("[data-tk-tab]");
  if (tab && state.modalOpen) {
    switchAuthMode(tab.dataset.tkTab);
    return;
  }
  const actionButton = event.target.closest("[data-tk-action]");
  if (actionButton?.dataset.tkAction === "social-login") {
    startSocialLogin(actionButton.dataset.tkSocialProvider);
    return;
  }
  if (actionButton?.dataset.tkAction === "toggle-password") {
    const modal = state.elements.modal;
    const password = modal.querySelector('input[name="password"]');
    const eye = actionButton;
    const show = password.type === "password";
    password.type = show ? "text" : "password";
    eye.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    eye.setAttribute("aria-label", show ? "隐藏密码" : "显示密码");
    password.focus();
  }
}

function socialProviderName(provider) {
  if (provider === "blogsclub") return "BlogsClub";
  if (provider === "microsoft") return "Microsoft";
  return "GitHub";
}

async function startSocialLogin(provider) {
  if (state.authSubmitting) return;
  const providerName = socialProviderName(provider);
  const enabled = Boolean(state.config?.[`${provider}Enabled`]);
  if (!enabled) {
    showFormError(`${providerName} 登录还没配置好，请先用邮箱登录`);
    return;
  }
  const captcha = state.authCaptcha;
  if (!captcha || !captcha.token) {
    showFormError(state.config?.capcatMock ? "请先点击上方的人机验证" : "请先完成上方的人机验证");
    return;
  }

  hideFormError();
  state.authSubmitting = true;
  state.socialLoginProvider = provider;
  setAuthSubmitting(true);
  try {
    const callbackURL = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const { response, data } = await apiFetch(`${state.authBase}/sign-in/social`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-captcha-response": captcha.token },
      body: JSON.stringify({ provider, callbackURL }),
    });
    const url = data?.url || data?.data?.url;
    if (!response.ok || !url) {
      const code = String(data?.code || data?.error?.code || "").toLowerCase();
      if (code.includes("account_not_linked")) {
        throw new Error("这个邮箱已经注册过，请先用邮箱和密码登录");
      }
      throw new Error(data?.message || `暂时无法发起 ${providerName} 登录，请稍后再试`);
    }
    window.location.assign(url);
  } catch (error) {
    state.authSubmitting = false;
    state.socialLoginProvider = "";
    setAuthSubmitting(false);
    state.authCaptcha?.reset();
    showFormError(error?.message || `${providerName} 登录暂时不可用，请稍后再试`);
  }
}

async function onAuthSubmit(event) {
  event.preventDefault();
  if (state.authSubmitting) return;
  const modal = state.elements.modal;
  const form = modal.querySelector("[data-tk-form]");
  const mode = state.modalMode;
  const name = String(form.elements.namedItem("name")?.value || "").trim();
  const email = String(form.elements.namedItem("email")?.value || "").trim();
  const password = String(form.elements.namedItem("password")?.value || "");

  hideFormError();
  if (mode === "register") {
    const nameLength = Array.from(name).length;
    if (nameLength < 1 || nameLength > 24) {
      showFormError("昵称请控制在 1~24 个字");
      form.elements.namedItem("name")?.focus();
      return;
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showFormError("请输入正确的邮箱地址");
    form.elements.namedItem("email")?.focus();
    return;
  }
  if (mode === "register") {
    if (password.length < 8) {
      showFormError("密码至少需要 8 位");
      form.elements.namedItem("password")?.focus();
      return;
    }
    if (Array.from(password).length > 128) {
      showFormError("密码太长了");
      return;
    }
  } else if (!password) {
    showFormError("请输入密码");
    form.elements.namedItem("password")?.focus();
    return;
  }

  const captcha = state.authCaptcha;
  if (!captcha || !captcha.token) {
    showFormError(state.config?.capcatMock ? "请先点击上方的人机验证" : "请先完成上方的人机验证");
    return;
  }

  state.authSubmitting = true;
  setAuthSubmitting(true);
  try {
    const path = mode === "register" ? "/sign-up/email" : "/sign-in/email";
    const body = mode === "register" ? { name, email, password } : { email, password };
    const { response, data } = await apiFetch(joinUrl(state.apiBase, `/api/auth${path}`), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-captcha-response": captcha.token },
      body: JSON.stringify(body),
    });
    if (!response.ok || !data?.user) {
      throw new Error(mapAuthError(data, response.status));
    }
    state.user = data.user;
    state.authReady = true;
    state.sessionCheckedAt = Date.now();
    cacheUser(state.user);
    state.authSubmitting = false;
    closeAuthModal();
    renderNav();
    renderEditor();
    await loadComments();
    if (state.pendingReplyId) {
      const target = state.comments.find((item) => item.id === state.pendingReplyId);
      state.pendingReplyId = null;
      if (target) {
        state.replyTo = target;
        renderEditor();
      }
    }
    showToast(mode === "register" ? "注册成功，已自动登录" : "登录成功，欢迎回来");
    if (state.replyTo) focusTextarea();
  } catch (error) {
    showFormError(error?.message || "操作失败，请稍后再试");
    state.authCaptcha?.reset();
  } finally {
    if (state.authSubmitting) {
      state.authSubmitting = false;
      setAuthSubmitting(false);
    }
  }
}

async function handleLogout() {
  if (!state.config || state.authActionPending) return;
  state.authActionPending = true;
  const logoutButton = document.querySelector('[data-tk-action="logout"]');
  if (logoutButton) {
    logoutButton.disabled = true;
    logoutButton.textContent = "正在退出…";
  }
  showToast("正在退出登录…");
  let ok = false;
  try {
    const { response } = await apiFetch(joinUrl(state.apiBase, "/api/auth/sign-out"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    ok = response.ok;
  } catch {
    ok = false;
  }
  if (!ok) {
    state.authActionPending = false;
    if (logoutButton) {
      logoutButton.disabled = false;
      logoutButton.textContent = "退出";
    }
    showToast("退出失败，请检查网络后重试");
    return;
  }
  state.user = null;
  state.sessionCheckedAt = Date.now();
  cacheUser(null);
  state.replyTo = null;
  state.pendingReplyId = null;
  state.draft = "";
  state.captchaPending = false;
  renderNav();
  renderEditor();
  await loadComments();
  state.authActionPending = false;
  showToast("已退出登录");
}

/* ---------- 个人资料：头像 / 昵称 ---------- */

function ensureProfileModal() {
  if (state.elements.profileModal) return state.elements.profileModal;
  const modal = document.createElement("div");
  modal.className = "tk-modal tk-profile-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="tk-modal-backdrop" data-tk-profile-close></div>
    <div class="tk-modal-card" role="dialog" aria-modal="true" aria-labelledby="tk-profile-title">
      <button type="button" class="tk-modal-close" data-tk-profile-close aria-label="关闭账号设置">${ICONS.close}</button>
      <div class="tk-modal-brand"><span class="tk-brand-mark">${ICONS.whale}</span><span>Tinkerlog 账号设置</span></div>
      <h3 class="tk-modal-title" id="tk-profile-title">个人资料</h3>
      <p class="tk-modal-sub">头像和昵称会显示在顶栏和评论区。</p>
      <div class="tk-profile-preview" data-tk-profile-preview></div>
      <div class="tk-profile-upload-actions">
        <label class="tk-btn tk-btn-soft tk-btn-sm" for="tk-profile-file">选择本地图片</label>
        <input class="tk-file-input" id="tk-profile-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
        <button type="button" class="tk-btn tk-btn-soft tk-btn-sm" data-tk-action="profile-clear-avatar">移除头像</button>
      </div>
      <form data-tk-profile-form novalidate>
        <div class="tk-field">
          <label for="tk-profile-name">昵称</label>
          <input id="tk-profile-name" name="name" type="text" maxlength="24" placeholder="1~24 个字" autocomplete="nickname">
        </div>
        <div class="tk-field">
          <label for="tk-profile-url">头像地址（可选）</label>
          <input id="tk-profile-url" name="image" type="text" maxlength="2048" placeholder="https://... 或 /img/avatar.jpg，也可以上传本地图片" autocomplete="off">
        </div>
        <p class="tk-field-hint">本地图片会自动居中裁成 160×160 头像并压缩；也可以填 https 图片地址或站内路径。</p>
        <div class="tk-form-error" data-tk-profile-error role="alert" hidden></div>
        <div class="tk-profile-actions">
          <button type="button" class="tk-btn tk-btn-soft" data-tk-profile-close>取消</button>
          <button type="submit" class="tk-btn tk-btn-primary" data-tk-profile-save><span data-tk-profile-save-label>保存</span></button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);
  state.elements.profileModal = modal;

  modal.addEventListener("click", (event) => {
    if (event.target.closest("[data-tk-profile-close]")) {
      closeProfileModal();
      return;
    }
    if (event.target.closest('[data-tk-action="profile-clear-avatar"]')) {
      state.profileImage = "";
      modal.querySelector("#tk-profile-url").value = "";
      modal.querySelector("#tk-profile-file").value = "";
      hideProfileError();
      updateProfilePreview();
    }
  });
  modal.querySelector("[data-tk-profile-form]").addEventListener("submit", onProfileSubmit);
  modal.querySelector("#tk-profile-name").addEventListener("input", () => {
    hideProfileError();
    updateProfilePreview();
  });
  modal.querySelector("#tk-profile-url").addEventListener("input", (event) => {
    const value = event.target.value.trim();
    if (value) state.profileImage = value;
    else if (!String(state.profileImage || "").startsWith("data:image/")) state.profileImage = "";
    hideProfileError();
    updateProfilePreview();
  });
  modal.querySelector("#tk-profile-file").addEventListener("change", (event) => {
    void handleProfileFile(event.target.files?.[0]);
  });
  return modal;
}

function updateProfilePreview() {
  const modal = state.elements.profileModal;
  if (!modal || !state.user) return;
  const nameInput = modal.querySelector("#tk-profile-name");
  const name = nameInput?.value.trim() || state.user.name;
  modal.querySelector("[data-tk-profile-preview]").innerHTML = avatarHtml(
    { ...state.user, name, image: state.profileImage || null },
    "tk-avatar-xl",
  );
}

function showProfileError(message) {
  const box = state.elements.profileModal?.querySelector("[data-tk-profile-error]");
  if (!box) return;
  box.textContent = message;
  box.hidden = false;
}

function hideProfileError() {
  const box = state.elements.profileModal?.querySelector("[data-tk-profile-error]");
  if (!box) return;
  box.hidden = true;
  box.textContent = "";
}

function setProfileSaving(busy) {
  const modal = state.elements.profileModal;
  if (!modal) return;
  const button = modal.querySelector("[data-tk-profile-save]");
  const label = modal.querySelector("[data-tk-profile-save-label]");
  if (button) button.disabled = busy;
  if (label) label.textContent = busy ? "保存中…" : "保存";
  modal.querySelectorAll("input").forEach((input) => {
    input.disabled = busy;
  });
}

function openProfileModal() {
  if (!state.config) {
    showToast("账号服务还在加载，稍等一下");
    return;
  }
  if (!state.user) {
    openAuthModal("login");
    return;
  }
  const modal = ensureProfileModal();
  state.profileOpen = true;
  state.profileSaving = false;
  state.profileImage = state.user.image || "";
  clearTimeout(modal._hideTimer);
  modal.hidden = false;
  document.body.classList.add("tk-no-scroll");
  modal.querySelector("#tk-profile-name").value = state.user.name || "";
  modal.querySelector("#tk-profile-url").value =
    state.user.image && !String(state.user.image).startsWith("data:") ? state.user.image : "";
  modal.querySelector("#tk-profile-file").value = "";
  hideProfileError();
  setProfileSaving(false);
  updateProfilePreview();
  requestAnimationFrame(() => {
    modal.classList.add("is-open");
    setTimeout(() => {
      if (state.profileOpen) modal.querySelector("#tk-profile-name")?.focus();
    }, 180);
  });
}

function closeProfileModal() {
  const modal = state.elements.profileModal;
  if (!modal || !state.profileOpen) return;
  state.profileOpen = false;
  modal.classList.remove("is-open");
  document.body.classList.remove("tk-no-scroll");
  clearTimeout(modal._hideTimer);
  modal._hideTimer = setTimeout(() => {
    if (!state.profileOpen) modal.hidden = true;
  }, 240);
}

async function decodeProfileImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to <img>
    }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取这张图片"));
    };
    img.src = url;
  });
}

async function handleProfileFile(file) {
  const modal = state.elements.profileModal;
  if (!modal || !file) return;
  hideProfileError();
  try {
    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) throw new Error("只支持 PNG / JPG / WebP / GIF 图片");
    if (file.size > 8 * 1024 * 1024) throw new Error("图片不能超过 8MB");
    const source = await decodeProfileImage(file);
    const size = 160;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const side = Math.min(source.width, source.height);
    ctx.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, size, size);
    source.close?.();
    let dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (!dataUrl.startsWith("data:image/")) dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    if (dataUrl.length > 310000) throw new Error("处理后的头像仍然太大，请换一张更小的图片");
    state.profileImage = dataUrl;
    modal.querySelector("#tk-profile-url").value = "";
    updateProfilePreview();
  } catch (error) {
    modal.querySelector("#tk-profile-file").value = "";
    showProfileError(error?.message || "头像处理失败，请换一张图片");
  }
}

async function onProfileSubmit(event) {
  event.preventDefault();
  if (state.profileSaving) return;
  const modal = state.elements.profileModal;
  if (!modal) return;
  const name = modal.querySelector("#tk-profile-name").value.trim();
  const nameLength = Array.from(name).length;
  hideProfileError();
  if (nameLength < 1 || nameLength > 24) {
    showProfileError("昵称请控制在 1~24 个字");
    modal.querySelector("#tk-profile-name").focus();
    return;
  }
  state.profileSaving = true;
  setProfileSaving(true);
  try {
    const { response, data } = await apiFetch(joinUrl(state.apiBase, "/api/profile"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, image: state.profileImage || null }),
    });
    if (response.status === 401) {
      state.user = null;
      cacheUser(null);
      state.profileSaving = false;
      closeProfileModal();
      renderNav();
      renderEditor();
      openAuthModal("login");
      showToast("登录已失效，请重新登录");
      return;
    }
    if (!response.ok || !data?.ok) throw new Error(data?.message || "保存失败，请稍后再试");
    state.user = { ...state.user, ...data.user };
    cacheUser(state.user);
    renderNav();
    renderEditor();
    closeProfileModal();
    showToast("头像和昵称已更新");
    await loadComments();
  } catch (error) {
    showProfileError(error?.message || "保存失败，请稍后再试");
  } finally {
    if (state.profileSaving) {
      state.profileSaving = false;
      setProfileSaving(false);
    }
  }
}

/* ---------- 评论区 ---------- */

function renderShell() {
  const mount = state.elements.comments;
  if (!mount) return;
  mount.classList.add("tk-root");
  mount.innerHTML = `<div class="tk-comments">
    <div class="tk-comments-head">
      <div>
        <h2 class="tk-comments-title">评论</h2>
      </div>
      <span class="tk-count" data-tk-count></span>
    </div>
    <div data-tk-editor></div>
    <div class="tk-list" data-tk-list></div>
  </div>`;
  renderEditor();
  renderList();
  updateCount();
}

function renderEditor() {
  if (!state.elements.comments) return;
  const container = state.elements.comments.querySelector("[data-tk-editor]");
  if (!container) return;

  hideCommentCaptcha();
  state.captchaPending = false;
  state.emojiPanelOpen = false;

  if (state.fatalError) {
    container.innerHTML = "";
    return;
  }

  if (!state.authReady) {
    container.innerHTML = `<div class="tk-editor"><div class="tk-editor-skeleton">
      <span class="tk-sk tk-sk-avatar"></span>
      <div class="tk-sk-grow"><span class="tk-sk tk-sk-line" style="width:32%"></span><span class="tk-sk tk-sk-line" style="width:86%"></span><span class="tk-sk tk-sk-line" style="width:58%"></span></div>
    </div></div>`;
    return;
  }

  if (!state.user) {
    container.innerHTML = `<div class="tk-editor tk-editor-locked">
      <span class="tk-locked-icon">${ICONS.chat}</span>
      <div class="tk-locked-text">
        <strong>登录后参与评论</strong>
        <span>和账号共用同一个登录态，不用再注册第二遍。</span>
      </div>
      <button type="button" class="tk-btn tk-btn-primary" data-tk-action="open-login">登录 / 注册</button>
    </div>`;
    return;
  }

  const reply = state.replyTo && state.comments.some((item) => item.id === state.replyTo.id) ? state.replyTo : null;
  if (state.replyTo && !reply) state.replyTo = null;

  container.innerHTML = `<div class="tk-editor tk-editor-active">
    ${reply ? `<div class="tk-reply-banner"><span>回复 <strong>@${escapeHtml(reply.author.name)}</strong></span><button type="button" data-tk-action="cancel-reply">取消回复</button></div>` : ""}
    <div class="tk-editor-main">
      ${avatarHtml(state.user)}
      <textarea class="tk-textarea" data-tk-draft maxlength="2000" placeholder="说点什么吧… 支持 Markdown，Ctrl + Enter 发表" aria-label="评论内容"></textarea>
    </div>
    <div class="tk-editor-foot">
      <span class="tk-as-user">以 <strong>${escapeHtml(state.user.name)}</strong> 的身份评论 <span class="tk-md-tip">· 支持 Markdown</span></span>
      <div class="tk-editor-right">
        <button type="button" class="tk-emoji-btn" data-tk-action="toggle-emoji" aria-expanded="false" title="插入表情"><span aria-hidden="true">😀</span><span>表情</span></button>
        <span class="tk-counter" data-tk-counter>0 / 2000</span>
        <button type="button" class="tk-btn tk-btn-primary" data-tk-action="submit-comment" disabled>发表评论</button>
      </div>
    </div>
    <div class="tk-emoji-panel" data-tk-emoji-panel hidden></div>
    <div class="tk-inline-error" data-tk-comment-error role="alert" hidden></div>
    <div class="tk-comment-captcha" data-tk-comment-captcha></div>
  </div>`;

  const textarea = container.querySelector("[data-tk-draft]");
  textarea.value = state.draft;
  updateCounter();
  mountCommentCaptcha();
}

function updateCounter() {
  if (!state.elements.comments) return;
  const counter = state.elements.comments.querySelector("[data-tk-counter]");
  const textarea = state.elements.comments.querySelector("[data-tk-draft]");
  if (!counter || !textarea) return;
  const length = Array.from(textarea.value).length;
  counter.textContent = `${length} / 2000`;
  counter.classList.toggle("is-warn", length > 1900);
}

/* ---------- B 站表情包（bmoji 小黄脸 + bilibili 大表情） ---------- */

const EMOJI_PACKS = [
  { key: "bmoji", prefix: "bmoji_", label: "B站小黄脸" },
  { key: "bilibili", prefix: "bb_", label: "B站大表情" },
];

async function loadEmojiData() {
  if (state.emojiData) return state.emojiData;
  const groups = await Promise.all(
    EMOJI_PACKS.map(async (pack) => {
      try {
        const response = await fetch(`${state.emojiBase}/${pack.key}/info.json`);
        if (!response.ok) throw new Error("emoji pack unavailable");
        const info = await response.json();
        return { pack, info: info && Array.isArray(info.items) ? info : null };
      } catch {
        return { pack, info: null };
      }
    }),
  );
  if (groups.some((group) => group.info)) state.emojiData = groups;
  return groups;
}

async function renderEmojiPanel() {
  const comments = state.elements.comments;
  const panel = comments?.querySelector("[data-tk-emoji-panel]");
  if (!panel) return;
  panel.innerHTML = '<div class="tk-emoji-loading">表情加载中…</div>';
  const groups = await loadEmojiData();
  if (!state.emojiPanelOpen || !panel.isConnected) return;

  panel.innerHTML = groups
    .map(({ pack, info }) => {
      if (!info) {
        return `<section class="tk-emoji-group"><h4>${escapeHtml(pack.label)}</h4><p class="tk-emoji-empty">加载失败，关掉再点一次「表情」重试</p></section>`;
      }
      const type = /^[a-z0-9]+$/i.test(String(info.type || "png")) ? String(info.type || "png").toLowerCase() : "png";
      const prefix = escapeHtml(info.prefix || pack.prefix);
      const buttons = info.items
        .map((rawItem) => {
          const item = String(rawItem).replace(/[^a-z0-9_-]/gi, "");
          if (!item) return "";
          const filename = `${info.prefix || pack.prefix}${item}`;
          const url = `${escapeHtml(state.emojiBase)}/${pack.key}/${prefix}${escapeHtml(item)}.${type}`;
          return `<button type="button" class="tk-emoji-item" data-tk-action="insert-emoji" data-tk-emoji="${pack.key}/${escapeHtml(filename)}" title="${escapeHtml(item)}" aria-label="${escapeHtml(item)}"><img src="${url}" alt="${escapeHtml(item)}" loading="lazy" draggable="false"></button>`;
        })
        .join("");
      return `<section class="tk-emoji-group"><h4>${escapeHtml(info.name || pack.label)}</h4><div class="tk-emoji-grid">${buttons}</div></section>`;
    })
    .join("");
}

function closeEmojiPanel() {
  state.emojiPanelOpen = false;
  const comments = state.elements.comments;
  const panel = comments?.querySelector("[data-tk-emoji-panel]");
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = "";
  }
  const button = comments?.querySelector('[data-tk-action="toggle-emoji"]');
  if (button) {
    button.classList.remove("is-active");
    button.setAttribute("aria-expanded", "false");
  }
}

function toggleEmojiPanel() {
  const comments = state.elements.comments;
  const panel = comments?.querySelector("[data-tk-emoji-panel]");
  if (!panel) return;
  state.emojiPanelOpen = !state.emojiPanelOpen;
  const button = comments.querySelector('[data-tk-action="toggle-emoji"]');
  if (button) {
    button.classList.toggle("is-active", state.emojiPanelOpen);
    button.setAttribute("aria-expanded", String(state.emojiPanelOpen));
  }
  if (!state.emojiPanelOpen) {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }
  panel.hidden = false;
  void renderEmojiPanel().then(() => {
    if (state.emojiPanelOpen && panel.isConnected) {
      requestAnimationFrame(() =>
        panel.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" }),
      );
    }
  });
}

function insertEmoji(value) {
  const comments = state.elements.comments;
  const textarea = comments?.querySelector("[data-tk-draft]");
  if (!textarea || !/^(?:bmoji|bilibili)\/[a-z0-9_-]+$/i.test(String(value || ""))) return;
  const token = `[[emoji:${value.toLowerCase()}]]`;
  const start = Number.isInteger(textarea.selectionStart) ? textarea.selectionStart : textarea.value.length;
  const end = Number.isInteger(textarea.selectionEnd) ? textarea.selectionEnd : start;
  textarea.value = textarea.value.slice(0, start) + token + textarea.value.slice(end);
  state.draft = textarea.value;
  textarea.focus({ preventScroll: true });
  const cursor = start + token.length;
  try {
    textarea.setSelectionRange(cursor, cursor);
  } catch {
    // ignore
  }
  updateCounter();
  hideCommentError();
}

function skeletonCards() {
  return [0, 1]
    .map(
      () => `<div class="tk-skeleton-card">
        <span class="tk-sk tk-sk-avatar"></span>
        <div class="tk-sk-grow"><span class="tk-sk tk-sk-line" style="width:26%"></span><span class="tk-sk tk-sk-line" style="width:92%"></span><span class="tk-sk tk-sk-line" style="width:64%"></span></div>
      </div>`,
    )
    .join("");
}

function commentHtml(comment) {
  const classes = ["tk-comment", comment.isOwn ? "tk-own" : "", comment.isAi ? "tk-ai-comment" : ""].filter(Boolean).join(" ");
  return `<article class="${classes}" data-comment-id="${escapeHtml(comment.id)}">
    ${avatarHtml(comment.author)}
    <div class="tk-comment-main">
      <div class="tk-comment-head">
        <span class="tk-name">${escapeHtml(comment.author.name)}</span>
        ${comment.isAi ? '<span class="tk-badge tk-badge-ai">AI</span>' : comment.isOwn ? '<span class="tk-badge">我</span>' : ""}
        <time class="tk-time" datetime="${escapeHtml(comment.createdAt)}" title="${escapeHtml(absoluteTime(comment.createdAt))}">${escapeHtml(relativeTime(comment.createdAt))}</time>
      </div>
      <div class="tk-comment-text">${formatContent(comment.content)}</div>
      <div class="tk-comment-actions">
        ${!comment.parentId ? `<button type="button" data-tk-action="reply" data-tk-id="${escapeHtml(comment.id)}">回复</button>` : ""}
        ${comment.isOwn ? `<button type="button" class="tk-danger" data-tk-action="delete" data-tk-id="${escapeHtml(comment.id)}">删除</button>` : ""}
      </div>
    </div>
  </article>`;
}

function renderList() {
  if (!state.elements.comments) return;
  const list = state.elements.comments.querySelector("[data-tk-list]");
  if (!list) return;

  if (state.fatalError) {
    list.innerHTML = `<div class="tk-empty">
      <strong>评论加载失败</strong>
      <span>${escapeHtml(state.fatalError)}</span>
      <button type="button" class="tk-btn tk-btn-primary" data-tk-action="retry-bootstrap">重新连接</button>
    </div>`;
    return;
  }

  if (state.commentsLoading && state.comments.length === 0) {
    list.innerHTML = skeletonCards();
    return;
  }

  if (state.commentsError) {
    list.innerHTML = `<div class="tk-empty">
      <strong>评论加载失败</strong>
      <span>${escapeHtml(state.commentsError)}</span>
      <button type="button" class="tk-btn tk-btn-primary" data-tk-action="retry-comments">重试</button>
    </div>`;
    return;
  }

  if (state.comments.length === 0) {
    list.innerHTML = `<div class="tk-empty">
      ${ICONS.whaleEmpty}
      <strong>还没有评论</strong>
      <span>${state.user ? "来坐第一排，说点什么吧。" : "登录后来说第一句吧。"}</span>
    </div>`;
    return;
  }

  const byId = new Map(state.comments.map((comment) => [comment.id, comment]));
  const roots = [];
  const replies = new Map();
  for (const comment of state.comments) {
    if (comment.parentId && byId.has(comment.parentId)) {
      if (!replies.has(comment.parentId)) replies.set(comment.parentId, []);
      replies.get(comment.parentId).push(comment);
    } else {
      roots.push(comment);
    }
  }

  list.innerHTML = roots
    .map((comment, index) => {
      const children = replies.get(comment.id) || [];
      return `<div class="tk-thread" style="animation-delay:${Math.min(index * 40, 240)}ms">
        ${commentHtml(comment)}
        ${children.length ? `<div class="tk-replies">${children.map(commentHtml).join("")}</div>` : ""}
      </div>`;
    })
    .join("");
}

function updateCount() {
  if (!state.elements.comments) return;
  const badge = state.elements.comments.querySelector("[data-tk-count]");
  if (!badge) return;
  if (state.fatalError) badge.textContent = "";
  else if (state.commentsLoading) badge.textContent = "加载中";
  else badge.textContent = `共 ${state.comments.length} 条`;
}

async function loadSession() {
  const previousRenderKey = authRenderKey();
  try {
    const { response, data } = await apiFetch(`${state.authBase}/get-session`);
    if (response.ok) {
      state.user = data?.user || null;
      cacheUser(state.user);
    } else if (response.status === 401 || response.status === 403) {
      state.user = null;
      cacheUser(null);
    }
  } catch {
    // 网络抖动时保留已经显示的缓存身份，后续交互仍由服务端校验。
  }
  state.sessionCheckedAt = Date.now();
  state.authReady = true;
  renderNav();
  if (previousRenderKey !== authRenderKey()) renderEditor();
}

async function loadComments() {
  state.commentsLoading = true;
  state.commentsError = null;
  if (state.comments.length === 0) renderList();
  updateCount();
  try {
    const { response, data } = await apiFetch(`${state.commentsBase}?page=${encodeURIComponent(state.page)}`);
    if (!response.ok || !data?.ok) throw new Error(data?.message || "加载失败，请稍后再试");
    state.comments = Array.isArray(data.items) ? data.items : [];
  } catch (error) {
    state.commentsError = error?.message || "网络异常，请稍后再试";
  } finally {
    state.commentsLoading = false;
    renderList();
    updateCount();
  }
}

function focusTextarea() {
  if (!state.elements.comments) return;
  const textarea = state.elements.comments.querySelector("[data-tk-draft]");
  if (!textarea) return;
  textarea.focus({ preventScroll: true });
  const end = textarea.value.length;
  try {
    textarea.setSelectionRange(end, end);
  } catch {
    // ignore
  }
}

function startReply(id) {
  const target = state.comments.find((comment) => comment.id === id);
  if (!target) return;
  if (!state.user) {
    state.pendingReplyId = id;
    openAuthModal("login");
    return;
  }
  state.replyTo = target;
  state.pendingReplyId = null;
  renderEditor();
  focusTextarea();
  requestAnimationFrame(() => {
    state.elements.comments
      ?.querySelector("[data-tk-editor]")
      ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
  });
}

function setCommentBusy(busy) {
  if (!state.elements.comments) return;
  const button = state.elements.comments.querySelector('[data-tk-action="submit-comment"]');
  const textarea = state.elements.comments.querySelector("[data-tk-draft]");
  if (button) {
    button.textContent = busy ? "发表中…" : "发表评论";
  }
  if (textarea) textarea.disabled = busy;
  updateCommentSubmitState();
}

function updateCommentSubmitState() {
  const button = state.elements.comments?.querySelector('[data-tk-action="submit-comment"]');
  if (!button) return;
  button.disabled = state.submitting || !state.commentCaptcha?.token;
}

function showCommentError(message) {
  const box = state.elements.comments?.querySelector("[data-tk-comment-error]");
  if (!box) {
    showToast(message);
    return;
  }
  box.textContent = message;
  box.hidden = false;
}

function hideCommentError() {
  const box = state.elements.comments?.querySelector("[data-tk-comment-error]");
  if (!box) return;
  box.hidden = true;
  box.textContent = "";
}

function hideCommentCaptcha() {
  if (state.commentCaptcha) {
    state.commentCaptcha.destroy();
    state.commentCaptcha = null;
  }
  const wrapper = state.elements.comments?.querySelector("[data-tk-comment-captcha]");
  if (wrapper) {
    wrapper.hidden = true;
    wrapper.innerHTML = "";
  }
  state.captchaPending = false;
}

function mountCommentCaptcha() {
  if (!state.elements.comments || !state.config) return;
  const wrapper = state.elements.comments.querySelector("[data-tk-comment-captcha]");
  if (!wrapper) return;
  if (state.commentCaptcha) {
    state.commentCaptcha.destroy();
    state.commentCaptcha = null;
  }
  wrapper.hidden = false;
  wrapper.innerHTML = `<p class="tk-captcha-hint">发送前点一下完成人机验证，验证通过后再点「发表评论」。</p><div data-tk-comment-captcha-box></div>`;
  const box = wrapper.querySelector("[data-tk-comment-captcha-box]");
  state.commentCaptcha = new CaptchaBox(box, {
    siteKey: state.config.capcatCommentSiteKey,
    endpoint: state.config.capcatCommentEndpoint,
    mock: state.config.capcatMock,
    onToken: (token) => {
      updateCommentSubmitState();
      if (token) hideCommentError();
    },
  });
  updateCommentSubmitState();
}

async function submitComment(captchaToken) {
  if (state.submitting || !state.elements.comments) return;
  if (!state.config) {
    showToast("服务还没准备好，稍等一下");
    return;
  }
  if (!state.user) {
    openAuthModal("login");
    return;
  }
  const captcha = captchaToken || state.commentCaptcha?.token || "";
  if (!captcha) {
    showCommentError(state.config?.capcatMock ? "请先点击上方的人机验证" : "请先完成上方的人机验证");
    state.elements.comments
      .querySelector("[data-tk-comment-captcha]")
      ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
    return;
  }

  const content = state.draft.trim();
  const length = Array.from(content).length;
  if (length === 0) {
    showCommentError("评论内容不能为空");
    focusTextarea();
    return;
  }
  if (length > 2000) {
    showCommentError("评论最多 2000 个字");
    return;
  }

  hideCommentError();
  state.submitting = true;
  setCommentBusy(true);

  try {
    const headers = { "Content-Type": "application/json" };
    headers["x-captcha-response"] = captcha;
    const replyTo = state.replyTo && state.comments.some((item) => item.id === state.replyTo.id) ? state.replyTo : null;
    const { response, data } = await apiFetch(state.commentsBase, {
      method: "POST",
      headers,
      body: JSON.stringify({ page: state.page, content, parentId: replyTo?.id || null }),
    });

    if (!response.ok || !data?.ok) {
      const code = data?.code;
      if (code === "CAPTCHA_REQUIRED") {
        state.submitting = false;
        setCommentBusy(false);
        state.commentCaptcha?.reset();
        showCommentError("请先完成上方的人机验证");
        return;
      }
      if (code === "CAPTCHA_FAILED") {
        state.submitting = false;
        setCommentBusy(false);
        state.commentCaptcha?.reset();
        showCommentError("人机验证失败，请再试一次");
        return;
      }
      if (code === "CAPTCHA_UNAVAILABLE") {
        state.submitting = false;
        setCommentBusy(false);
        showCommentError("人机验证服务暂时不可用，请稍后再试");
        return;
      }
      if (code === "UNAUTHORIZED") {
        state.submitting = false;
        state.user = null;
        cacheUser(null);
        setCommentBusy(false);
        renderNav();
        renderEditor();
        openAuthModal("login");
        showToast("登录已失效，请重新登录");
        return;
      }
      throw new Error(data?.message || "评论发表失败，请稍后再试");
    }

    const wasCaptcha = Boolean(data.captchaVerified);
    state.comments.push(data.comment);
    state.draft = "";
    state.replyTo = null;
    state.pendingReplyId = null;
    state.submitting = false;
    hideCommentCaptcha();
    renderEditor();
    renderList();
    updateCount();
    const aiWillReply = Boolean(state.config?.aiEnabled);
    showToast(aiWillReply ? "评论已发表，小鲸鱼正在回复…" : wasCaptcha ? "人机验证通过，评论已发表" : "评论已发表");
    if (aiWillReply) void requestAiReply(data.comment);
    requestAnimationFrame(() => {
      const node = state.elements.comments?.querySelector(`[data-comment-id="${data.comment.id}"]`);
      node?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    });
  } catch (error) {
    showCommentError(error?.message || "网络异常，请稍后再试");
  } finally {
    if (state.submitting) {
      state.submitting = false;
      setCommentBusy(false);
    }
  }
}

async function requestAiReply(comment) {
  if (!state.config?.aiEnabled || !comment?.id) return;
  const article = document.querySelector(".post-content.article-container, .article-container, article.post-content");
  const pageContext = String(article?.innerText || article?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2500);
  try {
    const { response, data } = await apiFetch(joinUrl(state.apiBase, "/api/ai/comment-reply"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId: comment.id, pageTitle: document.title, pageContext }),
    });
    if (!response.ok || !data?.ok || !data.comment) return;
    // 页面已经切换或评论被删除时不再追加
    if (!state.comments.some((item) => item.id === comment.id)) return;
    if (state.comments.some((item) => item.id === data.comment.id)) return;
    state.comments.push(data.comment);
    renderList();
    updateCount();
  } catch {
    // AI 自动回复失败不影响评论本身
  }
}

async function handleDelete(id) {
  const target = state.comments.find((comment) => comment.id === id);
  if (!target) return;
  const hasReplies = state.comments.some((comment) => comment.parentId === id);
  const question = `确定删除这条评论吗？${hasReplies ? "它下面的回复也会一起删除。" : ""}`;
  if (!window.confirm(question)) return;
  try {
    const { response, data } = await apiFetch(`${state.commentsBase}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!response.ok || !data?.ok) {
      if (data?.code === "UNAUTHORIZED") {
        state.user = null;
        cacheUser(null);
        renderNav();
        renderEditor();
        openAuthModal("login");
      }
      throw new Error(data?.message || "删除失败，请稍后再试");
    }
    state.comments = state.comments.filter((comment) => comment.id !== id && comment.parentId !== id);
    if (state.replyTo && !state.comments.some((comment) => comment.id === state.replyTo.id)) {
      state.replyTo = null;
    }
    renderEditor();
    renderList();
    updateCount();
    showToast("评论已删除");
  } catch (error) {
    showToast(error?.message || "删除失败，请稍后再试");
  }
}

/* ---------- 事件委托 ---------- */

function onNavClick(event) {
  const button = event.target.closest("[data-tk-action]");
  if (!button) {
    const capsule = event.target.closest(".tk-user");
    if (capsule) capsule.classList.toggle("is-open");
    return;
  }
  if (button.dataset.tkAction === "open-login") openAuthModal("login");
  else if (button.dataset.tkAction === "open-profile") openProfileModal();
  else if (button.dataset.tkAction === "logout") handleLogout();
}

function onCommentsClick(event) {
  const button = event.target.closest("[data-tk-action]");
  if (!button || !state.elements.comments.contains(button)) return;
  const action = button.dataset.tkAction;
  if (action === "open-login") openAuthModal("login");
  else if (action === "retry-bootstrap") retryBootstrap();
  else if (action === "retry-comments") loadComments();
  else if (action === "cancel-reply") {
    state.replyTo = null;
    renderEditor();
    focusTextarea();
  } else if (action === "submit-comment") submitComment();
  else if (action === "reply") startReply(button.dataset.tkId);
  else if (action === "delete") handleDelete(button.dataset.tkId);
  else if (action === "toggle-emoji") toggleEmojiPanel();
  else if (action === "insert-emoji") insertEmoji(button.dataset.tkEmoji);
}

function onCommentsInput(event) {
  if (event.target.matches("[data-tk-draft]")) {
    state.draft = event.target.value;
    updateCounter();
    hideCommentError();
  }
}

function onCommentsKeydown(event) {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && event.target.matches("[data-tk-draft]")) {
    event.preventDefault();
    submitComment();
  }
}

function onDocumentKeydown(event) {
  if (!state.modalOpen) {
    if (event.key === "Escape" && state.profileOpen) closeProfileModal();
    if (event.key === "Escape" && state.emojiPanelOpen) closeEmojiPanel();
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    closeAuthModal();
    return;
  }
  if (event.key === "Tab") {
    const modal = state.elements.modal;
    const card = modal?.querySelector(".tk-modal-card");
    if (!card) return;
    const focusables = [
      ...card.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'),
    ].filter((element) => element.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

function onDocumentClick(event) {
  if (!state.emojiPanelOpen) return;
  if (event.target.closest?.("[data-tk-emoji-panel], [data-tk-action='toggle-emoji']")) return;
  closeEmojiPanel();
}

/* ---------- 启动 ---------- */

async function retryBootstrap() {
  await bootstrap();
}

async function bootstrap() {
  state.fatalError = null;
  surfaceAuthRedirectError();

  // 先用上次的登录资料立即渲染，避免每次整页进入或 PJAX 都露出骨架屏。
  if (!state.authReady || !state.user) {
    const cachedUser = readCachedUser();
    if (cachedUser) {
      state.user = cachedUser;
      state.authReady = true;
    }
  }

  const hasComments = Boolean(state.elements.comments);
  state.commentsLoading = hasComments;
  state.commentsError = null;
  renderNav();
  if (hasComments) renderShell();

  state.authBase = joinUrl(state.apiBase, "/api/auth");
  state.commentsBase = joinUrl(state.apiBase, "/api/comments");

  try {
    if (!state.config) {
      const { response, data } = await apiFetch(joinUrl(state.apiBase, "/api/config"));
      if (!response.ok || !data?.ok) throw new Error("config failed");
      state.config = data;
    }
  } catch {
    state.config = null;
    state.fatalError = "连接不上账号服务，请确认后端已启动，或稍后再试。";
    state.authReady = true;
    state.commentsLoading = false;
    state.user = null;
    renderNav();
    renderShell();
    return;
  }

  const shouldCheckSession =
    !state.sessionCheckedAt || Date.now() - state.sessionCheckedAt > SESSION_REVALIDATE_MS;
  const tasks = [];
  if (hasComments) tasks.push(loadComments());
  if (shouldCheckSession) tasks.push(loadSession());
  if (tasks.length) await Promise.all(tasks);
}

export async function initTinkAuth(options = {}) {
  // 同一页面可能经过 Swup/PJAX 多次进入，先把上一页的临时状态清掉。
  if (state.commentCaptcha) {
    state.commentCaptcha.destroy();
    state.commentCaptcha = null;
  }
  if (state.modalOpen) closeAuthModal();
  if (state.profileOpen) closeProfileModal();
  state.submitting = false;
  state.captchaPending = false;
  state.emojiPanelOpen = false;
  state.profileImage = "";
  state.profileSaving = false;
  state.draft = "";
  state.replyTo = null;
  state.pendingReplyId = null;
  state.comments = [];
  state.commentsError = null;
  state.fatalError = null;

  if (typeof options.apiBase === "string") state.apiBase = stripTrailingSlash(options.apiBase);
  if (typeof options.emojiBase === "string") {
    state.emojiBase = stripTrailingSlash(options.emojiBase) || "/emoji/waline";
  }
  state.elements.nav =
    typeof options.navMount === "string" ? document.querySelector(options.navMount) : options.navMount || null;
  state.elements.comments =
    typeof options.commentsMount === "string"
      ? document.querySelector(options.commentsMount)
      : options.commentsMount || null;

  if (state.elements.comments) {
    state.page = options.page || state.elements.comments.dataset.page || window.location.pathname;
  }

  ensureToast();
  if (!state.listenersBound) {
    document.addEventListener("keydown", onDocumentKeydown);
    document.addEventListener("click", onDocumentClick);
    state.listenersBound = true;
  }
  if (state.elements.nav) state.elements.nav.addEventListener("click", onNavClick);
  if (state.elements.comments) {
    state.elements.comments.addEventListener("click", onCommentsClick);
    state.elements.comments.addEventListener("input", onCommentsInput);
    state.elements.comments.addEventListener("keydown", onCommentsKeydown);
  }
  state.inited = true;
  await bootstrap();
}

export default initTinkAuth;
