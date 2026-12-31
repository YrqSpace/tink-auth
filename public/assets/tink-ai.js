// 全站 AI 聊天助手「小鲸鱼」：右下角悬浮气泡，调用 /api/ai/chat。
// 独立于账号弹窗和评论区，PJAX 切换页面后仍保持同一个会话。

const GREETING = "你好，我是 Tinklog 的 AI 助手小鲸鱼。想了解博客、文章或建站相关的什么，都可以问我。";
const MAX_INPUT = 1000;
const MAX_HISTORY = 12;

const aiState = {
  root: null,
  apiBase: "",
  open: false,
  sending: false,
  history: [],
  ui: [{ role: "assistant", content: GREETING }],
  elements: {},
};

function stripTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function createRoot() {
  const root = document.createElement("div");
  root.id = "tk-ai-root";
  root.className = "tk-ai";
  root.innerHTML = `
    <section class="tk-ai-panel" aria-label="AI 助手小鲸鱼" hidden>
      <header class="tk-ai-head">
        <div class="tk-ai-head-main">
          <span class="tk-ai-avatar" aria-hidden="true">鲸</span>
          <div>
            <strong class="tk-ai-title">小鲸鱼</strong>
            <span class="tk-ai-sub">Tinklog AI 助手</span>
          </div>
        </div>
        <button type="button" class="tk-ai-close" aria-label="关闭 AI 助手">×</button>
      </header>
      <div class="tk-ai-messages" role="log" aria-live="polite"></div>
      <form class="tk-ai-form" autocomplete="off">
        <textarea class="tk-ai-input" rows="1" maxlength="${MAX_INPUT}" placeholder="问问博客、文章或建站相关的问题…" aria-label="输入问题"></textarea>
        <button type="submit" class="tk-ai-send" aria-label="发送">发送</button>
      </form>
      <p class="tk-ai-foot">AI 生成内容可能有误，请以实际情况为准</p>
    </section>
    <button type="button" class="tk-ai-fab" aria-label="打开 AI 助手" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.3-4.1-.9L3 21l1.4-5.1A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>
    </button>`;
  document.body.appendChild(root);
  aiState.root = root;
  aiState.elements = {
    panel: root.querySelector(".tk-ai-panel"),
    fab: root.querySelector(".tk-ai-fab"),
    close: root.querySelector(".tk-ai-close"),
    messages: root.querySelector(".tk-ai-messages"),
    form: root.querySelector(".tk-ai-form"),
    input: root.querySelector(".tk-ai-input"),
    send: root.querySelector(".tk-ai-send"),
  };

  aiState.elements.fab.addEventListener("click", () => setOpen(!aiState.open));
  aiState.elements.close.addEventListener("click", () => setOpen(false));
  aiState.elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitMessage();
  });
  aiState.elements.input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void submitMessage();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && aiState.open) {
      event.preventDefault();
      setOpen(false);
    }
  });
}

function setOpen(open) {
  aiState.open = Boolean(open);
  if (!aiState.elements.panel) return;
  aiState.elements.panel.hidden = !aiState.open;
  aiState.elements.fab.setAttribute("aria-expanded", aiState.open ? "true" : "false");
  aiState.elements.fab.classList.toggle("is-open", aiState.open);
  aiState.root?.classList.toggle("is-open", aiState.open);
  if (aiState.open) {
    renderMessages();
    requestAnimationFrame(() => {
      aiState.elements.input?.focus();
      scrollToBottom();
    });
  }
}

function renderMessages(extra = null) {
  const box = aiState.elements.messages;
  if (!box) return;
  box.innerHTML = "";
  for (const message of aiState.ui) {
    const row = document.createElement("div");
    row.className = `tk-ai-msg ${message.role === "user" ? "is-user" : "is-assistant"}${message.error ? " is-error" : ""}`;
    const bubble = document.createElement("div");
    bubble.className = "tk-ai-bubble";
    bubble.textContent = message.content;
    row.appendChild(bubble);
    box.appendChild(row);
  }
  if (extra) box.appendChild(extra);
  scrollToBottom();
}

function scrollToBottom() {
  const box = aiState.elements.messages;
  if (box) box.scrollTop = box.scrollHeight;
}

function typingElement() {
  const row = document.createElement("div");
  row.className = "tk-ai-msg is-assistant tk-ai-typing";
  row.innerHTML = '<div class="tk-ai-bubble"><span></span><span></span><span></span></div>';
  return row;
}

async function submitMessage() {
  if (aiState.sending) return;
  const input = aiState.elements.input;
  const text = String(input?.value || "").trim();
  if (!text) return;
  if (text.length > MAX_INPUT) {
    input.value = text.slice(0, MAX_INPUT);
  }

  const userMessage = { role: "user", content: text.slice(0, MAX_INPUT) };
  aiState.ui.push(userMessage);
  aiState.history.push(userMessage);
  input.value = "";
  aiState.sending = true;
  aiState.elements.send.disabled = true;
  aiState.elements.input.disabled = true;
  renderMessages(typingElement());
  const typing = aiState.elements.messages.querySelector(".tk-ai-typing");
  if (typing) typing.setAttribute("aria-label", "小鲸鱼正在思考");

  try {
    const response = await fetch(`${stripTrailingSlash(aiState.apiBase)}/api/ai/chat`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: aiState.history.slice(-MAX_HISTORY),
        page: window.location.pathname,
        pageTitle: document.title,
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok || !data.reply) {
      throw new Error(data?.message || "AI 助手暂时没有回应");
    }
    const assistantMessage = { role: "assistant", content: String(data.reply) };
    aiState.history.push(assistantMessage);
    aiState.ui.push(assistantMessage);
    if (aiState.history.length > MAX_HISTORY) aiState.history = aiState.history.slice(-MAX_HISTORY);
    renderMessages();
  } catch (error) {
    aiState.ui.push({
      role: "assistant",
      content: error?.message || "我暂时开小差了，稍后再试一次吧。",
      error: true,
    });
    renderMessages();
  } finally {
    aiState.sending = false;
    if (aiState.elements.send) aiState.elements.send.disabled = false;
    if (aiState.elements.input) {
      aiState.elements.input.disabled = false;
      if (aiState.open) aiState.elements.input.focus();
    }
  }
}

export async function initTinkAiChat(options = {}) {
  const apiBase = stripTrailingSlash(
    options.apiBase ||
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? `http://${window.location.hostname}:3000`
        : window.location.origin),
  );
  aiState.apiBase = apiBase;
  if (aiState.root && document.body.contains(aiState.root)) return;

  try {
    const response = await fetch(`${apiBase}/api/config`, { cache: "no-store" });
    if (!response.ok) return;
    const config = await response.json();
    if (!config?.ok || !config.aiEnabled) return;
  } catch {
    return;
  }
  if (!document.body) return;
  createRoot();
  renderMessages();
}

export default initTinkAiChat;
