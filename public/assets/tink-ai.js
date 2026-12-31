// 全站 AI 聊天助手「小鲸鱼」：优先挂在博客右侧设置栏里，调用 /api/ai/chat。
// 独立于账号弹窗和评论区，PJAX 切换页面后仍保持同一个会话。

const GREETING = "你好，我是 Tinklog 的 AI 助手小鲸鱼。想了解博客、文章或建站相关的什么，都可以问我。";
const MAX_INPUT = 1000;
const MAX_HISTORY = 12;
const AVATAR_LOGO =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#4f8ef7"/><path d="M9 26.5c2.6-7.6 12.5-10.6 19.3-6.8 2 1.1 3.6 2.6 4.8 4.4l4.4-3.2c1.1 2.7 1.1 5.8.1 8.6-3.7 6.8-12.4 9.6-20.2 6.9-4-1.4-7.1-4.3-8.4-7.8 3.6.9 6.9.8 9.9-.8-3.8-.1-7-1.2-9.9-3.1z" fill="#fff" opacity=".95"/><circle cx="22" cy="24.2" r="1.7" fill="#3b6ff0"/><path d="M28 17.2c1.5-2.2 3.6-3.4 6-3.5-.6 2.2-1.5 4-3 5.4" fill="#fff" opacity=".9"/></svg>';

const aiState = {
  root: null,
  trigger: null,
  docked: false,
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

function getPageContext() {
  const article = document.querySelector(".post-content.article-container, .article-container, article.post-content");
  const raw = article?.innerText || article?.textContent || "";
  const pageContext = raw.replace(/\s+/g, " ").trim().slice(0, 5000);
  const heading = document.querySelector("h1");
  const pageTitle = String(heading?.textContent || document.title || "").replace(/\s+/g, " ").trim().slice(0, 200);
  return { pageTitle, pageContext };
}

function positionDockedPanel() {
  if (!aiState.docked || !aiState.elements.panel || !aiState.trigger) return;
  const group = aiState.trigger.closest(".rs_show") || aiState.trigger;
  const rect = group.getBoundingClientRect();
  const bottom = Math.max(12, window.innerHeight - rect.top + 10);
  aiState.elements.panel.style.bottom = `${Math.round(bottom)}px`;
}

function createRoot(dockTrigger = null) {
  const docked = Boolean(dockTrigger);
  const root = document.createElement("div");
  root.id = "tk-ai-root";
  root.className = `tk-ai${docked ? " tk-ai-docked" : ""}`;
  root.innerHTML = `
    <section class="tk-ai-panel" aria-label="AI 助手小鲸鱼" hidden>
      <header class="tk-ai-head">
        <div class="tk-ai-head-main">
          <span class="tk-ai-avatar" aria-hidden="true">${AVATAR_LOGO}</span>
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
    ${docked ? "" : `<button type="button" class="tk-ai-fab" aria-label="打开 AI 助手" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.3-4.1-.9L3 21l1.4-5.1A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>
    </button>`}`;
  document.body.appendChild(root);
  aiState.root = root;
  aiState.docked = docked;
  aiState.trigger = dockTrigger || root.querySelector(".tk-ai-fab");
  aiState.elements = {
    panel: root.querySelector(".tk-ai-panel"),
    fab: root.querySelector(".tk-ai-fab"),
    close: root.querySelector(".tk-ai-close"),
    messages: root.querySelector(".tk-ai-messages"),
    form: root.querySelector(".tk-ai-form"),
    input: root.querySelector(".tk-ai-input"),
    send: root.querySelector(".tk-ai-send"),
  };

  if (dockTrigger) {
    dockTrigger.hidden = false;
    dockTrigger.setAttribute("aria-expanded", "false");
  }
  if (aiState.trigger && aiState.trigger.dataset.tkAiBound !== "1") {
    aiState.trigger.dataset.tkAiBound = "1";
    aiState.trigger.addEventListener("click", () => setOpen(!aiState.open));
  }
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
  if (!aiState.keydownBound) {
    aiState.keydownBound = true;
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && aiState.open) {
        event.preventDefault();
        setOpen(false);
      }
    });
    window.addEventListener("resize", () => {
      if (aiState.open) positionDockedPanel();
    });
  }
}

function setOpen(open) {
  aiState.open = Boolean(open);
  if (!aiState.elements.panel) return;
  aiState.elements.panel.hidden = !aiState.open;
  if (aiState.trigger) {
    aiState.trigger.setAttribute("aria-expanded", aiState.open ? "true" : "false");
    aiState.trigger.classList.toggle("is-open", aiState.open);
  }
  aiState.root?.classList.toggle("is-open", aiState.open);
  if (aiState.open) {
    if (aiState.docked) positionDockedPanel();
    renderMessages();
    requestAnimationFrame(() => {
      aiState.elements.input?.focus();
      scrollToBottom();
    });
  }
}

function teardownRoot() {
  aiState.root?.remove();
  aiState.root = null;
  aiState.open = false;
  aiState.elements = {};
  if (aiState.trigger) {
    aiState.trigger.hidden = true;
    aiState.trigger.classList.remove("is-open");
    aiState.trigger.setAttribute("aria-expanded", "false");
  }
  aiState.trigger = null;
  aiState.docked = false;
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
        ...getPageContext(),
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
    const message =
      error instanceof TypeError && /fetch/i.test(String(error.message))
        ? "网络有点问题，消息没发出去，请稍后再试。"
        : error?.message || "我暂时开小差了，稍后再试一次吧。";
    aiState.ui.push({
      role: "assistant",
      content: message,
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
  const dockTrigger = document.getElementById("tk-ai-trigger");
  if (aiState.root && document.body.contains(aiState.root)) {
    // PJAX 会替换右侧栏节点：把旧的触发器换成新节点，聊天面板和会话保持不动。
    if (dockTrigger && aiState.trigger !== dockTrigger) {
      aiState.docked = true;
      aiState.root.classList.add("tk-ai-docked");
      aiState.trigger = dockTrigger;
      dockTrigger.hidden = false;
      dockTrigger.setAttribute("aria-expanded", aiState.open ? "true" : "false");
      if (dockTrigger.dataset.tkAiBound !== "1") {
        dockTrigger.dataset.tkAiBound = "1";
        dockTrigger.addEventListener("click", () => setOpen(!aiState.open));
      }
      if (aiState.open) positionDockedPanel();
    } else if (dockTrigger) {
      dockTrigger.hidden = false;
    }
    return;
  }
  if (!document.body) return;
  createRoot(dockTrigger);
  renderMessages();
  try {
    const response = await fetch(`${apiBase}/api/config`, { cache: "no-store" });
    const config = response.ok ? await response.json() : null;
    if (!config?.ok || !config.aiEnabled) {
      teardownRoot();
      return;
    }
  } catch {
    teardownRoot();
    return;
  }
}

export default initTinkAiChat;
