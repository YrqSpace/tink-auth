import test from "node:test";
import assert from "node:assert/strict";

import {
  buildChatMessages,
  buildCommentReplyMessages,
  SITE_RSS_URL,
  SITE_SITEMAP_URL,
} from "../lib/ai.js";

test("AI prompts know the site sitemap and RSS address", () => {
  const chatSystem = buildChatMessages(
    [{ role: "user", content: "怎么订阅你的博客？" }],
    "/p/hello-world/",
    "你好,世界",
  ).find((message) => message.role === "system").content;
  assert.ok(chatSystem.includes(SITE_SITEMAP_URL));
  assert.ok(chatSystem.includes(SITE_RSS_URL));
  assert.match(chatSystem, /站点地图/);
  assert.match(chatSystem, /RSS/);

  const commentSystem = buildCommentReplyMessages({
    author: "访客",
    content: "更新怎么追？",
    page: "/p/hello-world/",
    pageTitle: "你好,世界",
  }).find((message) => message.role === "system").content;
  assert.ok(commentSystem.includes(SITE_SITEMAP_URL));
  assert.ok(commentSystem.includes(SITE_RSS_URL));
});
