export function getGithubConfig() {
  const clientId = String(process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GITHUB_CLIENT_SECRET || "").trim();
  return {
    enabled: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}
