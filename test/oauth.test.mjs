import test from "node:test";
import assert from "node:assert/strict";

import {
  BLOGSCLUB_TOKEN_URL,
  BLOGSCLUB_USERINFO_URL,
  buildBlogsclubProvider,
} from "../lib/blogsclub.js";
import { getMicrosoftConfig } from "../lib/microsoft.js";

test("BlogsClub provider exchanges code and maps blogger profile", async () => {
  const calls = [];
  const redirectURI = "https://api.tink.kz.ci/api/auth/callback/blogsclub";
  const fetchImpl = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === BLOGSCLUB_TOKEN_URL) {
      return new Response(
        JSON.stringify({
          status: 200,
          msg: "ok",
          access_token: "access-1",
          token_type: "Bearer",
          expires_in: 604800,
          refresh_token: "refresh-1",
          scope: "basic,email",
          openid: "123",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url.startsWith(BLOGSCLUB_USERINFO_URL)) {
      const parsed = new URL(url);
      assert.equal(parsed.searchParams.get("access_token"), "access-1");
      return new Response(
        JSON.stringify({
          status: 200,
          msg: "ok",
          data: {
            openid: "123",
            blog_name: "TinkerLog",
            blogger_avatar: "https://www.blogsclub.org/avatar.png",
            verified: 1,
            blog_url: "https://tink.kz.ci",
            email: "Owner@Example.com",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    throw new Error(`unexpected url ${url}`);
  };

  const provider = buildBlogsclubProvider(
    { clientId: "app-id", clientSecret: "app-key" },
    { redirectURI, fetchImpl },
  );
  assert.equal(provider.providerId, "blogsclub");
  assert.equal(provider.pkce, false);
  assert.deepEqual(provider.scopes, ["basic,email"]);
  assert.equal(provider.redirectURI, redirectURI);

  const tokens = await provider.getToken({ code: "one-time-code", redirectURI });
  assert.equal(tokens.accessToken, "access-1");
  assert.equal(tokens.refreshToken, "refresh-1");
  assert.equal(tokens.tokenType, "Bearer");
  assert.deepEqual(tokens.scopes, ["basic", "email"]);
  assert.ok(tokens.accessTokenExpiresAt instanceof Date);
  assert.ok(tokens.refreshTokenExpiresAt instanceof Date);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["Content-Type"], "application/x-www-form-urlencoded");
  const sent = new URLSearchParams(calls[0].init.body);
  assert.equal(sent.get("grant_type"), "authorization_code");
  assert.equal(sent.get("code"), "one-time-code");
  assert.equal(sent.get("redirect_uri"), redirectURI);
  assert.equal(sent.get("client_id"), "app-id");
  assert.equal(sent.get("client_secret"), "app-key");

  const profile = await provider.getUserInfo(tokens);
  assert.equal(profile.id, "123");
  assert.equal(profile.openid, "123");
  assert.equal(profile.name, "TinkerLog");
  assert.equal(profile.email, "owner@example.com");
  assert.equal(profile.image, "https://www.blogsclub.org/avatar.png");
  assert.equal(profile.verified, true);
  assert.equal(provider.accountSubject({ profile }), "123");
  assert.equal(provider.mapProfileToUser(profile).email, "owner@example.com");
});

test("BlogsClub provider surfaces upstream token failure", async () => {
  const provider = buildBlogsclubProvider(
    { clientId: "app-id", clientSecret: "app-key" },
    {
      redirectURI: "https://api.tink.kz.ci/api/auth/callback/blogsclub",
      fetchImpl: async () =>
        new Response(JSON.stringify({ status: 400, msg: "invalid code" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
    },
  );
  await assert.rejects(
    provider.getToken({ code: "bad", redirectURI: "https://api.tink.kz.ci/api/auth/callback/blogsclub" }),
    /invalid code/,
  );
});

test("Microsoft config only enables when both credentials are set", () => {
  const keys = ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "MICROSOFT_TENANT_ID"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    delete process.env.MICROSOFT_CLIENT_ID;
    delete process.env.MICROSOFT_CLIENT_SECRET;
    delete process.env.MICROSOFT_TENANT_ID;
    assert.equal(getMicrosoftConfig().enabled, false);
    process.env.MICROSOFT_CLIENT_ID = "ms-client";
    process.env.MICROSOFT_CLIENT_SECRET = "ms-secret";
    const config = getMicrosoftConfig();
    assert.equal(config.enabled, true);
    assert.equal(config.tenantId, "common");
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
