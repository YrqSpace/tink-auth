import test from "node:test";
import assert from "node:assert/strict";
import {
  RISK_THRESHOLDS,
  assessCommentRisk,
  countLinks,
  looksLikeAd,
  looksLikeSpamPattern,
} from "../lib/risk.js";

const OLD_ACCOUNT = RISK_THRESHOLDS.newAccountMs + 60_000;

test("正常的老账号评论不触发验证码", () => {
  const result = assessCommentRisk({
    content: "写得很清楚，收藏了。",
    accountAgeMs: OLD_ACCOUNT,
    userCount1m: 0,
    userCount10m: 1,
    ipCount10m: 1,
    duplicateCount10m: 0,
  });
  assert.equal(result.requiresCaptcha, false);
  assert.deepEqual(result.reasons, []);
});

test("刚注册的新号触发 new_account", () => {
  const result = assessCommentRisk({ content: "第一楼", accountAgeMs: 1000 });
  assert.equal(result.requiresCaptcha, true);
  assert.ok(result.reasons.includes("new_account"));
});

test("未知注册时间时不按新号处理", () => {
  const result = assessCommentRisk({ content: "第一楼", accountAgeMs: null });
  assert.equal(result.requiresCaptcha, false);
});

test("一分钟内第三条、十分钟内第七条触发频率风控", () => {
  assert.equal(assessCommentRisk({ content: "嗯", accountAgeMs: OLD_ACCOUNT, userCount1m: 1 }).requiresCaptcha, false);
  const burst = assessCommentRisk({ content: "嗯", accountAgeMs: OLD_ACCOUNT, userCount1m: 2 });
  assert.ok(burst.reasons.includes("user_rate_1m"));

  const sustained = assessCommentRisk({ content: "嗯", accountAgeMs: OLD_ACCOUNT, userCount10m: 6 });
  assert.ok(sustained.reasons.includes("user_rate_10m"));
});

test("同一 IP 十分钟内第七条触发 ip_rate_10m", () => {
  assert.equal(assessCommentRisk({ content: "嗯", accountAgeMs: OLD_ACCOUNT, ipCount10m: 5 }).requiresCaptcha, false);
  const result = assessCommentRisk({ content: "嗯", accountAgeMs: OLD_ACCOUNT, ipCount10m: 6 });
  assert.ok(result.reasons.includes("ip_rate_10m"));
});

test("十分钟内重复内容触发 duplicate_content", () => {
  const result = assessCommentRisk({
    content: "复读机",
    accountAgeMs: OLD_ACCOUNT,
    duplicateCount10m: 1,
  });
  assert.ok(result.reasons.includes("duplicate_content"));
});

test("链接计数：协议链接、裸域名、邮箱和中文标点", () => {
  assert.equal(countLinks("看这个 https://example.com/a?b=1 挺好的"), 1);
  assert.equal(countLinks("https://example.com 和 https://example.org 两个"), 2);
  assert.equal(countLinks("https://example.com 和 example.org 两个"), 2);
  assert.equal(countLinks("www.example.com"), 1);
  assert.equal(countLinks("我的邮箱是 test@example.com"), 0);
  assert.equal(countLinks("没有链接，只有句号。"), 0);
});

test("两个及以上链接触发 too_many_links", () => {
  assert.equal(
    assessCommentRisk({ content: "看看 https://example.com", accountAgeMs: OLD_ACCOUNT }).requiresCaptcha,
    false,
  );
  const result = assessCommentRisk({
    content: "看看 https://example.com 和 https://example.org",
    accountAgeMs: OLD_ACCOUNT,
  });
  assert.ok(result.reasons.includes("too_many_links"));
});

test("广告文案识别", () => {
  assert.equal(looksLikeAd("我平时也用微信，不过很少看群"), false);
  assert.equal(looksLikeAd("这篇文章写得不错，学习了"), false);
  assert.equal(looksLikeAd("加微信 abc12345 领取福利"), true);
  assert.equal(looksLikeAd("兼职刷单日赚三百"), true);
  assert.equal(looksLikeAd("点击链接进入我的主页"), true);
  assert.equal(looksLikeAd("扫码领取免费资料"), true);
});

test("刷屏重复字符识别", () => {
  assert.equal(looksLikeSpamPattern("哈哈哈哈哈哈哈哈哈"), false);
  assert.equal(looksLikeSpamPattern("哈哈哈哈哈哈哈哈哈哈哈哈"), true);
  assert.equal(looksLikeSpamPattern("正常的一句话"), false);
});

test("多个规则同时命中时原因去重且完整", () => {
  const result = assessCommentRisk({
    content: "加微信 abc12345，看看 https://a.example 和 https://b.example",
    accountAgeMs: 1000,
    userCount1m: 5,
    userCount10m: 9,
    ipCount10m: 9,
    duplicateCount10m: 2,
  });
  assert.equal(result.requiresCaptcha, true);
  for (const reason of [
    "new_account",
    "user_rate_1m",
    "user_rate_10m",
    "ip_rate_10m",
    "duplicate_content",
    "too_many_links",
    "ad_like",
  ]) {
    assert.ok(result.reasons.includes(reason), `缺少 ${reason}`);
  }
});
