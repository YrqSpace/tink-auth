import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAvatarImage, normalizeDisplayName } from "../lib/profile.js";

test("昵称：trim、去控制字符、字数限制", () => {
  assert.equal(normalizeDisplayName("  小鲸鱼  "), "小鲸鱼");
  assert.equal(normalizeDisplayName("A\u0000B\nC"), "ABC");
  assert.equal(normalizeDisplayName("字".repeat(24)), "字".repeat(24));
  assert.throws(() => normalizeDisplayName("   "), /昵称不能为空/);
  assert.throws(() => normalizeDisplayName("字".repeat(25)), /昵称最多/);
  assert.throws(() => normalizeDisplayName(123), /昵称不能为空/);
});

test("头像：https / 站内路径 / data URL / 清空", () => {
  assert.equal(normalizeAvatarImage(null), null);
  assert.equal(normalizeAvatarImage(""), null);
  assert.equal(normalizeAvatarImage("   "), null);
  assert.equal(normalizeAvatarImage("https://example.com/a.png"), "https://example.com/a.png");
  assert.equal(normalizeAvatarImage("  /img/avatar.jpg "), "/img/avatar.jpg");
  const data = "data:image/webp;base64,UklGRhIAAABXRUJQ";
  assert.equal(normalizeAvatarImage(data), data);
});

test("头像：拦截不安全或不支持的地址", () => {
  assert.throws(() => normalizeAvatarImage("javascript:alert(1)"), /头像请填写/);
  assert.throws(() => normalizeAvatarImage("http://example.com/a.png"), /头像请填写/);
  assert.throws(() => normalizeAvatarImage("//evil.com/a.png"), /头像请填写/);
  assert.throws(() => normalizeAvatarImage("/img/a b.png"), /头像地址不正确/);
  assert.throws(() => normalizeAvatarImage("data:image/svg+xml;base64,PHN2Zz4="), /头像请填写/);
  assert.throws(() => normalizeAvatarImage(`data:image/png;base64,${"A".repeat(330000)}`), /头像图片太大/);
  assert.throws(() => normalizeAvatarImage({}), /头像格式不正确/);
});
