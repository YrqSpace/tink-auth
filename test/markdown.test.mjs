import test from "node:test";
import assert from "node:assert/strict";
import { formatContent } from "../public/assets/tink-auth.js";

test("普通文本和换行", () => {
  assert.equal(formatContent("你好\n世界"), "<p>你好<br>世界</p>");
  assert.equal(formatContent(""), "");
});

test("加粗、斜体、删除线", () => {
  assert.equal(
    formatContent("**粗体** *斜体* ~~删除~~"),
    "<p><strong>粗体</strong> <em>斜体</em> <del>删除</del></p>",
  );
});

test("行内代码里的 Markdown 不再解析", () => {
  assert.equal(
    formatContent("看 `**不要加粗** <b>` 就行"),
    '<p>看 <code class="tk-inline-code">**不要加粗** &lt;b&gt;</code> 就行</p>',
  );
});

test("围栏代码块保留原样并转义 HTML", () => {
  const html = formatContent("```js\nconst a = 1 < 2;\n**no bold**\n```");
  assert.equal(
    html,
    '<pre class="tk-code-block"><span class="tk-code-lang">js</span><code>const a = 1 &lt; 2;\n**no bold**</code></pre>',
  );
});

test("Markdown 链接", () => {
  const html = formatContent("[DeepSeek](https://example.com/a?x=1&y=2)");
  assert.equal(
    html,
    '<p><a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="nofollow ugc noopener noreferrer">DeepSeek</a></p>',
  );
});

test("裸链接自动识别并去掉尾部标点", () => {
  const html = formatContent("看 https://example.com/a?x=1。");
  assert.equal(
    html,
    '<p>看 <a href="https://example.com/a?x=1" target="_blank" rel="nofollow ugc noopener noreferrer">https://example.com/a?x=1</a>。</p>',
  );
});

test("原始 HTML 全部转义，危险协议链接不生成 a 标签", () => {
  const html = formatContent('<script>alert(1)</script><img src=x onerror=alert(1)> [点我](javascript:alert(1))');
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes('href="javascript'));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
});

test("引用、无序列表、有序列表、标题、分隔线", () => {
  assert.equal(formatContent("> 一句引用\n> 第二行"), '<blockquote class="tk-md-quote">一句引用<br>第二行</blockquote>');
  assert.equal(
    formatContent("- 第一条\n- 第二条 **重点**"),
    '<ul class="tk-md-list"><li>第一条</li><li>第二条 <strong>重点</strong></li></ul>',
  );
  assert.equal(
    formatContent("1. 一\n2. 二"),
    '<ol class="tk-md-list tk-md-list-ordered"><li>一</li><li>二</li></ol>',
  );
  assert.equal(formatContent("### 小标题"), '<div class="tk-md-heading tk-md-h3">小标题</div>');
  assert.equal(formatContent("---"), '<hr class="tk-md-hr">');
});

test("白名单表情标记渲染为本地原图，代码里的不渲染", () => {
  const html = formatContent("好耶[[emoji:bilibili/bb_cute]] 和 [[emoji:bmoji/bmoji_win]]");
  assert.ok(html.includes('class="tk-emoji tk-emoji-bilibili"'));
  assert.ok(html.includes('src="/emoji/waline/bilibili/bb_cute.png"'));
  assert.ok(html.includes('class="tk-emoji tk-emoji-bmoji"'));
  assert.ok(html.includes('src="/emoji/waline/bmoji/bmoji_win.png"'));
  assert.ok(!html.includes("[[emoji:"));

  const code = formatContent("`[[emoji:bmoji/bmoji_win]]`");
  assert.ok(!code.includes("<img"));
  assert.ok(code.includes("[[emoji:bmoji/bmoji_win]]"));
});

test("xss 标记不会从 Markdown 语法里注入", () => {
  const html = formatContent("**<svg onload=alert(1)>** [<img src=x onerror=alert(1)>](https://example.com)");
  assert.ok(!html.includes("<svg"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;svg onload=alert(1)&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
});

test("多段落 + 列表 + 引用组合", () => {
  const html = formatContent("第一段\n继续\n\n- 项目\n\n> 引用\n\n```\ncode\n```\n\n结尾");
  assert.ok(html.startsWith("<p>第一段<br>继续</p>"));
  assert.ok(html.includes('<ul class="tk-md-list"><li>项目</li></ul>'));
  assert.ok(html.includes('<blockquote class="tk-md-quote">引用</blockquote>'));
  assert.ok(html.includes('<pre class="tk-code-block"><code>code</code></pre>'));
  assert.ok(html.endsWith("<p>结尾</p>"));
});
