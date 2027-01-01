// Microsoft 账户登录（个人 Microsoft 账户 + 工作/学校账户）。
// 在 Azure Portal → 应用注册创建应用，Web 回调地址：
// https://api.tink.kz.ci/api/auth/callback/microsoft
export function getMicrosoftConfig() {
  const clientId = String(process.env.MICROSOFT_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.MICROSOFT_CLIENT_SECRET || "").trim();
  const tenantId = String(process.env.MICROSOFT_TENANT_ID || "common").trim() || "common";
  return {
    enabled: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    tenantId,
  };
}
