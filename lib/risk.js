// 评论风控：纯函数，方便单测。
// 命中任意一条不直接拒绝，只作为风险原因记录；评论的人机验证现在每次都强制要求。

export const RISK_THRESHOLDS = {
  newAccountMs: 10 * 60 * 1000,
  userPerMinute: 2, // 60 秒内已有 2 条，下一条（第 3 条）要验证
  userPer10Minutes: 6, // 10 分钟内已有 6 条，下一条要验证
  ipPer10Minutes: 6,
  maxLinks: 2, // 链接数 >= 2 要验证
};

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"'，。！？、）】》]+/gi;
const BARE_DOMAIN_RE =
  /(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|cn|net|org|top|xyz|io|cc|me|tv|co|info|site|online|shop|vip|club|link|ly|app|dev|pro|biz|ru|tk|ml|ga|cf|gq)(?![a-z0-9-])/gi;

const AD_PATTERNS = [
  /(?:加|联系|私聊|私信|戳)\s*(?:我|他|她|下)?\s*(?:微信|薇信|vx|v信|wx|qq|扣扣|telegram|tg|飞机群?)/i,
  /(?:微信|薇信|vx|v信|wx|qq|telegram|tg)\s*(?:号|群)?\s*[:：]?\s*[a-z0-9_-]{5,}/i,
  /(?:兼职|刷单|返利|日赚|躺赚|稳赚|暴利|一夜暴富|免费领取|低价代充|低价充值|博彩|赌博|色情|约炮|裸聊|外围|办证|代开发票|贷款秒批)/i,
  /(?:点击|点开|访问|进入)\s*(?:我的|下方|下方我的)?\s*(?:链接|网址|主页|头像|简介)/i,
  /(?:扫码|扫一扫)\s*(?:领取|加|进群|关注|下载)/,
];

const REPEAT_RE = /(.)\1{9,}/u;

export function normalizeContent(content) {
  return String(content ?? "")
    .normalize("NFKC")
    .toLowerCase();
}

export function countLinks(content) {
  const text = normalizeContent(content);
  const urls = text.match(URL_RE) || [];
  const rest = text.replace(URL_RE, " ");
  const bare = rest.match(BARE_DOMAIN_RE) || [];
  return urls.length + bare.length;
}

export function looksLikeAd(content) {
  const text = normalizeContent(content);
  return AD_PATTERNS.some((pattern) => pattern.test(text));
}

export function looksLikeSpamPattern(content) {
  return REPEAT_RE.test(normalizeContent(content));
}

/**
 * @param {object} input
 * @param {string} input.content
 * @param {number|null} [input.accountAgeMs] 账号注册至今的毫秒数，未知传 null
 * @param {number} [input.userCount1m] 该用户最近 1 分钟已发评论数
 * @param {number} [input.userCount10m] 该用户最近 10 分钟已发评论数
 * @param {number} [input.ipCount10m] 同一 IP 最近 10 分钟已发评论数
 * @param {number} [input.duplicateCount10m] 该用户最近 10 分钟相同内容评论数
 * @returns {{requiresCaptcha: boolean, reasons: string[]}}
 */
export function assessCommentRisk(input) {
  const {
    content,
    accountAgeMs = null,
    userCount1m = 0,
    userCount10m = 0,
    ipCount10m = 0,
    duplicateCount10m = 0,
  } = input || {};

  const reasons = [];

  if (accountAgeMs !== null && accountAgeMs !== undefined) {
    const age = Number(accountAgeMs);
    if (Number.isFinite(age) && age >= 0 && age < RISK_THRESHOLDS.newAccountMs) {
      reasons.push("new_account");
    }
  }
  if (Number(userCount1m) >= RISK_THRESHOLDS.userPerMinute) reasons.push("user_rate_1m");
  if (Number(userCount10m) >= RISK_THRESHOLDS.userPer10Minutes) reasons.push("user_rate_10m");
  if (Number(ipCount10m) >= RISK_THRESHOLDS.ipPer10Minutes) reasons.push("ip_rate_10m");
  if (Number(duplicateCount10m) >= 1) reasons.push("duplicate_content");

  const links = countLinks(content);
  if (links >= RISK_THRESHOLDS.maxLinks) reasons.push("too_many_links");
  if (looksLikeAd(content)) reasons.push("ad_like");
  if (looksLikeSpamPattern(content)) reasons.push("spam_pattern");

  return { requiresCaptcha: reasons.length > 0, reasons };
}
