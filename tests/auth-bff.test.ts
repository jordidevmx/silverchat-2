import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Context } from "@netlify/functions";
import {
  buildSetCookie,
  parseCookies,
  REDIRECT_COOKIE,
} from "../netlify/functions/_lib/cookies.ts";
import { safeRedirect } from "../netlify/functions/_lib/cors.ts";
import { resendGrant, validResend } from "../netlify/functions/_lib/resend.ts";
import backup, { allowAttempt } from "../netlify/functions/auth-backup-code-verify.ts";
import callback from "../netlify/functions/auth-callback.ts";
import logout from "../netlify/functions/auth-logout.ts";
import refresh from "../netlify/functions/auth-refresh.ts";
import signin from "../netlify/functions/auth-signin.ts";

process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_PUBLISHABLE_KEY = "test-anon";
process.env.SUPABASE_SECRET_KEY = "test-service-only";
process.env.SITE_URL = "https://silverchat.test";
process.env.ALLOWED_ORIGINS = "https://silverchat.test";
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const userId = "11111111-1111-4111-8111-111111111111";
const factorId = "22222222-2222-4222-8222-222222222222";
const challengeId = "33333333-3333-4333-8333-333333333333";
const user = {
  id: userId,
  email: "person@example.test",
  aud: "authenticated",
  role: "authenticated",
  factors: [{ id: factorId, status: "verified", factor_type: "totp" }],
  user_metadata: {},
  app_metadata: {},
};
function token(aal: string, sessionId?: string) {
  return `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: userId, aal, ...(sessionId ? { session_id: sessionId } : {}), exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) })).toString("base64url")}.testsignature`;
}
function session(aal = "aal1", refresh_token = "rotated-first", sessionId?: string) {
  return {
    access_token: token(aal, sessionId),
    refresh_token,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user,
  };
}
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function request(path: string, body: unknown = {}, cookie = true, authorization = false) {
  return new Request(`https://silverchat.test/api/auth/${path}`, {
    method: "POST",
    headers: {
      Origin: "https://silverchat.test",
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: "sb-refresh-token=original-refresh" } : {}),
      ...(authorization ? { Authorization: `Bearer ${token("aal1")}` } : {}),
    },
    body: JSON.stringify(body),
  });
}
const context = { ip: "192.0.2.1" } as Context;
function firstUrl(urls: string[]): string {
  const [first] = urls;
  assert.ok(first);
  return first;
}
const sessionId = "44444444-4444-4444-8444-444444444444";
const deviceRowId = "55555555-5555-4555-8555-555555555555";

test("cookie flags and parser preserve encoded values and ignore malformed values", () => {
  const value = buildSetCookie("sb-refresh-token", "a=b%", 604800);
  for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", "Max-Age=604800"])
    assert.ok(value.includes(flag));
  assert.equal(parseCookies(value)["sb-refresh-token"], "a=b%");
  assert.equal(parseCookies("bad=%ZZ; good=ok").good, "ok");
});
test("redirects preserve local query/hash but reject external and auth destinations", () => {
  assert.equal(safeRedirect("/chats/thread?tab=media#last"), "/chats/thread?tab=media#last");
  for (const path of [
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/auth/login",
    "/api/auth/logout",
    "/chats\n",
  ])
    assert.equal(safeRedirect(path), "/chats");
});
test("refresh rejects missing/hostile origins before any upstream call", async () => {
  globalThis.fetch = async () => {
    throw new Error("must not reach upstream");
  };
  for (const origin of ["null", "https://evil.test", "https://silverchat.test.evil.test", ""]) {
    const req = request("refresh");
    if (origin) req.headers.set("Origin", origin);
    else req.headers.delete("Origin");
    assert.equal((await refresh(req)).status, 403);
  }
});
test("refresh requires POST and a refresh cookie", async () => {
  const get = new Request("https://silverchat.test/api/auth/refresh", {
    headers: { Origin: "https://silverchat.test" },
  });
  assert.equal((await refresh(get)).status, 405);
  const missing = await refresh(request("refresh", {}, false));
  assert.equal(missing.status, 401);
  assert.equal((await missing.json()).error, "no_session");
});
test("normal refresh rotates cookie and flags pending MFA", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/token?")) return response(session());
    if (url.endsWith("/user")) return response(user);
    if (url.endsWith("/challenge"))
      return response({ id: challengeId, type: "totp", expires_at: Date.now() + 300000 });
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh"));
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.mfaRequired, true);
  assert.equal(body.mfaChallengeId, challengeId);
  assert.ok(result.headers.get("set-cookie")?.includes("rotated-first"));
  assert.equal(body.refresh_token, undefined);
});
test("TOTP challenge uses refreshed session, returns AAL2, and sets the NEW verify cookie", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/token?")) {
      assert.equal(JSON.parse(String(init?.body)).refresh_token, "original-refresh");
      return response(session());
    }
    if (url.endsWith("/challenge")) {
      assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token("aal1")}`);
      return response({ id: challengeId, type: "totp" });
    }
    if (url.endsWith("/verify")) {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.code, "123456");
      assert.equal(body.challenge_id, challengeId);
      return response(session("aal2", "upgraded-aal2-refresh"));
    }
    if (url.endsWith("/user")) return response(user);
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh", { totp_code: "123456", factor_id: factorId }));
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.aal, "aal2");
  assert.equal(body.mfaRequired, false);
  assert.ok(result.headers.get("set-cookie")?.includes("upgraded-aal2-refresh"));
  assert.ok(!JSON.stringify(body).includes("upgraded-aal2-refresh"));
  assert.equal(calls.filter((url) => url.endsWith("/challenge")).length, 1);
});
test("invalid TOTP returns 401 without clearing rotated session cookie", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/token?")) return response(session());
    if (url.endsWith("/challenge")) return response({ id: challengeId, type: "totp" });
    if (url.endsWith("/verify"))
      return response({ code: "mfa_verification_failed", msg: "Invalid code" }, 422);
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh", { totp_code: "000000", factor_id: factorId }));
  assert.equal(result.status, 401);
  assert.deepEqual(await result.json(), { error: "invalid_totp" });
  assert.ok(result.headers.get("set-cookie")?.includes("rotated-first"));
  assert.ok(!result.headers.get("set-cookie")?.includes("Max-Age=0"));
});
test("AAL2 survives an ordinary refresh without requiring TOTP again", async () => {
  globalThis.fetch = async (input) =>
    String(input).endsWith("/user") ? response(user) : response(session("aal2", "next-aal2"));
  const result = await refresh(request("refresh"));
  const body = await result.json();
  assert.equal(body.aal, "aal2");
  assert.equal(body.mfaRequired, false);
  assert.equal(body.mfaChallengeId, null);
});
test("expired refresh clears cookie; malformed TOTP does not", async () => {
  globalThis.fetch = async () =>
    response({ error_code: "refresh_token_not_found", msg: "Invalid refresh token" }, 400);
  const expired = await refresh(request("refresh"));
  assert.equal(expired.status, 401);
  assert.ok(expired.headers.get("set-cookie")?.includes("Max-Age=0"));
  const malformed = await refresh(request("refresh", { totp_code: "x", factor_id: factorId }));
  assert.equal(malformed.status, 400);
  assert.equal(malformed.headers.get("set-cookie"), null);
});
test("callback validates missing tokens and untrusted Origin", async () => {
  assert.ok(
    (await callback(new Request("https://silverchat.test/api/auth/callback"))).headers
      .get("location")
      ?.endsWith("missing_token"),
  );
  assert.equal(
    (
      await callback(
        new Request("https://silverchat.test/api/auth/callback?code=test", {
          headers: { Origin: "https://evil.test" },
        }),
      )
    ).status,
    403,
  );
});
test("token-hash callback sets cookie, no-store, and preserves safe destination", async () => {
  globalThis.fetch = async () => response(session());
  const result = await callback(
    new Request(
      "https://silverchat.test/api/auth/callback?token_hash=test&type=email&redirect=%2Fchats%3Ftab%3Dmedia",
      { headers: { Cookie: `${REDIRECT_COOKIE}=${encodeURIComponent("/chats?tab=media")}` } },
    ),
  );
  assert.equal(result.status, 303);
  const location = new URL(result.headers.get("location") ?? "");
  assert.equal(location.pathname, "/auth/post-login");
  assert.equal(location.searchParams.get("redirect"), "/chats?tab=media");
  assert.ok(result.headers.get("set-cookie")?.includes("rotated-first"));
  assert.equal(result.headers.get("referrer-policy"), "no-referrer");
  assert.equal(result.headers.get("cache-control"), "no-store");
});
test("login requires captcha, disables user creation, and reports unknown emails", async () => {
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.create_user, false);
    assert.deepEqual(body.gotrue_meta_security, { captcha_token: "verified" });
    return response(
      { msg: "Signups not allowed for otp", code: "otp_disabled", error_code: "otp_disabled" },
      422,
    );
  };
  const result = await signin(
    request("signin", { email: "absent@example.test", mode: "login", turnstileToken: "verified" }),
    context,
  );
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: "account_not_found" });
  assert.equal(
    result.headers.getSetCookie().some((value) => value.startsWith(`${REDIRECT_COOKIE}=`)),
    false,
  );
  assert.equal(
    result.headers.getSetCookie().some((value) => value.startsWith("sb-resend=")),
    false,
  );
});
test("login still reports missing accounts when GoTrue returns signup_disabled", async () => {
  globalThis.fetch = async () =>
    response(
      { msg: "Signups not allowed", code: "signup_disabled", error_code: "signup_disabled" },
      422,
    );
  const result = await signin(
    request("signin", { email: "absent@example.test", mode: "login", turnstileToken: "verified" }),
    context,
  );
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: "account_not_found" });
});
test("resend reports unknown accounts only without a valid signup grant", async () => {
  globalThis.fetch = async () =>
    response(
      { msg: "Signups not allowed for otp", code: "otp_disabled", error_code: "otp_disabled" },
      422,
    );
  const missing = await signin(
    request("signin", { email: "absent@example.test", mode: "resend", turnstileToken: "verified" }),
    context,
  );
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: "account_not_found" });
  const granted = request("signin", {
    email: "new@example.test",
    mode: "resend",
    turnstileToken: "verified",
  });
  granted.headers.set("Cookie", `sb-resend=${encodeURIComponent(resendGrant("new@example.test"))}`);
  const disabled = await signin(granted, context);
  assert.equal(disabled.status, 503);
  assert.deepEqual(await disabled.json(), { error: "signin_unavailable" });
});
test("unexpected GoTrue sign-in failures surface instead of claiming success", async () => {
  globalThis.fetch = async () =>
    response({ code: "unexpected_failure", msg: "Error sending magic link" }, 500);
  const result = await signin(
    request("signin", { email: "person@example.test", mode: "login", turnstileToken: "verified" }),
    context,
  );
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { error: "signin_unavailable" });
  assert.equal(result.headers.getSetCookie().length, 0);
});
test("signin surfaces the project email throttle and never logs the address", async () => {
  const logged: unknown[][] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  try {
    globalThis.fetch = async () =>
      response(
        { code: 429, error_code: "over_email_send_rate_limit", msg: "email rate limit exceeded" },
        429,
      );
    const result = await signin(
      request("signin", {
        email: "person@example.test",
        mode: "login",
        turnstileToken: "verified",
      }),
      context,
    );
    assert.equal(result.status, 429);
    assert.deepEqual(await result.json(), { error: "rate_limited" });
  } finally {
    console.error = originalError;
  }
  assert.deepEqual(logged, [
    ["[auth-signin] otp_failed", { status: 429, code: "over_email_send_rate_limit" }],
  ]);
  assert.equal(JSON.stringify(logged).includes("person@example.test"), false);
});
test("a tokenless request is delegated to Supabase so CAPTCHA can reject it", async () => {
  let called = false;
  let body: { gotrue_meta_security?: { captcha_token?: string } } | undefined;
  globalThis.fetch = async (_input, init) => {
    called = true;
    body = JSON.parse(String(init?.body));
    return response(
      { code: 400, error_code: "captcha_failed", msg: "captcha protection: request disallowed" },
      400,
    );
  };
  const result = await signin(
    request("signin", { email: "new@example.test", mode: "signup" }),
    context,
  );
  assert.equal(called, true);
  assert.equal(result.status, 400);
  assert.deepEqual(await result.json(), { error: "captcha_failed" });
  assert.equal(body?.gotrue_meta_security?.captcha_token, undefined);
});
test("tokenless login and resend reach Supabase while CAPTCHA is disabled", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return response({});
  };
  for (const mode of ["login", "resend"] as const) {
    const result = await signin(request("signin", { email: "person@example.test", mode }), context);
    assert.equal(result.status, 200);
  }
  assert.equal(calls, 2);
});
test("signin sends the publishable key, never the service key, to GoTrue", async () => {
  let apiKey = "";
  globalThis.fetch = async (_input, init) => {
    apiKey = new Headers(init?.headers).get("apikey") ?? "";
    return response({});
  };
  const result = await signin(
    request("signin", {
      email: "person@example.test",
      mode: "login",
      turnstileToken: "verified",
    }),
    context,
  );
  assert.equal(result.status, 200);
  assert.equal(apiKey, "test-anon");
});
test("signup forwards the captcha token to Supabase and sets a signed resend grant", async () => {
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.create_user, true);
    assert.deepEqual(body.gotrue_meta_security, { captcha_token: "verified" });
    return response({});
  };
  const result = await signin(
    request("signin", { email: "new@example.test", mode: "signup", turnstileToken: "verified" }),
    context,
  );
  assert.equal(result.status, 200);
  assert.ok(result.headers.get("set-cookie")?.includes("sb-resend="));
});
test("a Supabase captcha rejection returns captcha_failed without a resend grant", async () => {
  globalThis.fetch = async () =>
    response(
      { code: 400, error_code: "captcha_failed", msg: "captcha protection: request disallowed" },
      400,
    );
  const result = await signin(
    request("signin", { email: "new@example.test", mode: "signup", turnstileToken: "expired" }),
    context,
  );
  assert.equal(result.status, 400);
  assert.deepEqual(await result.json(), { error: "captcha_failed" });
  assert.equal(
    result.headers.getSetCookie().some((value) => value.startsWith("sb-resend=")),
    false,
  );
});
test("resend grant is bound to the captcha-verified email and rejects tampering", () => {
  const grant = resendGrant("first@example.test");
  assert.equal(validResend(grant, "first@example.test"), true);
  assert.equal(validResend(grant, "other@example.test"), false);
  assert.equal(validResend(`${grant}x`, "first@example.test"), false);
});
test("backup recovery requires authenticated email ownership, not a body email", async () => {
  globalThis.fetch = async () => {
    throw new Error("must not use admin API");
  };
  const result = await backup(
    request(
      "backup-code-verify",
      { email: "victim@example.test", code: "ABCDEFGHIJ", mfaChallengeId: challengeId },
      false,
    ),
    context,
  );
  assert.equal(result.status, 401);
});
test("backup limiter permits five attempts and resets after 15 minutes", () => {
  for (let n = 0; n < 5; n++) assert.equal(allowAttempt("192.0.2.12", 1000), true);
  assert.equal(allowAttempt("192.0.2.12", 2000), false);
  assert.equal(allowAttempt("192.0.2.12", 901001), true);
});
test("logout passes access JWT, not user ID, and uses local scope", async () => {
  let called = false;
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith("/user")) return response(user);
    assert.ok(String(input).includes("scope=local"));
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token("aal1")}`);
    called = true;
    return new Response(null, { status: 204 });
  };
  const result = await logout(request("logout", {}, true, true));
  assert.equal(result.status, 200);
  assert.equal(called, true);
  assert.ok(result.headers.get("set-cookie")?.includes("Max-Age=0"));
});

test("PKCE callback exchanges the same browser verifier with default email templates", async () => {
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.auth_code, "email-code");
    assert.equal(body.code_verifier, "browser-verifier");
    return response(session());
  };
  const result = await callback(
    new Request("https://silverchat.test/api/auth/callback?code=email-code", {
      headers: {
        Cookie: `sb-pkce-code-verifier=base64-${Buffer.from(JSON.stringify("browser-verifier")).toString("base64url")}`,
      },
    }),
  );
  assert.equal(result.status, 303);
  assert.ok(result.headers.get("location")?.includes("/auth/post-login?at="));
});
test("concurrent backup redemption deletes factors only for the atomic winner", async () => {
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update("ABCDEFGHIJ").digest("hex");
  let used = false;
  let deletions = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/two_factor_backup_codes")) return response([{ code_hash: hash }]);
    if (url.endsWith("/rpc/consume_backup_code")) {
      const data = JSON.parse(String(init?.body));
      assert.equal(data.p_user_id, userId);
      assert.equal(data.p_challenge_id, challengeId);
      const winner = !used;
      used = true;
      return response(winner);
    }
    if (url.endsWith(`/admin/users/${userId}/factors`) && init?.method === "GET")
      return response([{ id: factorId }]);
    if (url.endsWith(`/admin/users/${userId}/factors/${factorId}`)) {
      deletions++;
      return response({});
    }
    if (url.endsWith(`/admin/users/${userId}`)) return response(user);
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const body = { code: "ABCDEFGHIJ", mfaChallengeId: challengeId };
  const results = await Promise.all([
    backup(request("backup-code-verify", body, true, true), { ip: "192.0.2.80" } as Context),
    backup(request("backup-code-verify", body, true, true), { ip: "192.0.2.81" } as Context),
  ]);
  const payloads = await Promise.all(results.map((result) => result.json()));
  assert.equal(payloads.filter((payload) => payload.success).length, 1);
  assert.equal(deletions, 1);
});
test("global logout uses JWT and global scope after MFA", async () => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      return new Response(null, { status: 204 });
    }
    assert.ok(url.includes("scope=global"));
    return new Response(null, { status: 204 });
  };
  const req = request("logout-all", { scope: "global" }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2")}`);
  assert.equal((await logout(req)).status, 200);
});

test("enrollment preserves the cookie session and returns the QR setup material", async () => {
  const withoutFactors = { ...user, factors: [] };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/token?")) return response({ ...session(), user: withoutFactors });
    if (url.endsWith("/user")) return response(withoutFactors);
    if (url.includes("/rest/v1/two_factor_backup_codes")) {
      assert.equal(init?.method, "DELETE");
      return response([]);
    }
    if (url.endsWith("/factors") && init?.method === "POST")
      return response({
        id: factorId,
        type: "totp",
        totp: { qr_code: "<svg></svg>", secret: "setup-key", uri: "otpauth://totp/test" },
      });
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh", { action: "enroll" }));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).enrollment.id, factorId);
  assert.ok(result.headers.get("set-cookie")?.includes("rotated-first"));
});
test("backup regeneration requires fresh TOTP and submits ten hashes atomically", async () => {
  const hashes = Array.from({ length: 10 }, (_, index) => index.toString(16).repeat(64));
  let replaced = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/token?")) return response(session("aal2"));
    if (url.endsWith("/user")) return response(user);
    if (url.endsWith("/challenge")) return response({ id: challengeId, type: "totp" });
    if (url.endsWith("/verify")) return response(session("aal2", "freshly-verified"));
    if (url.endsWith("/rpc/replace_backup_codes")) {
      assert.deepEqual(JSON.parse(String(init?.body)), { p_user_id: userId, p_hashes: hashes });
      replaced = true;
      return response(null);
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const denied = await refresh(
    request("refresh", { action: "replace_backups", backup_hashes: hashes }),
  );
  assert.equal(denied.status, 403);
  assert.equal(replaced, false);
  const allowed = await refresh(
    request("refresh", {
      action: "replace_backups",
      totp_code: "123456",
      factor_id: factorId,
      backup_hashes: hashes,
    }),
  );
  assert.equal(allowed.status, 200);
  assert.equal(replaced, true);
});

test("sign out others preserves current cookie and sends JWT with others scope", async () => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      return new Response(null, { status: 204 });
    }
    assert.ok(url.includes("scope=others"));
    return new Response(null, { status: 204 });
  };
  const req = request("logout-all", { scope: "others" }, true, true);
  req.headers.set("Authorization", `Bearer ${token("aal2")}`);
  const result = await logout(req);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("set-cookie"), null);
});
test("failed other-device revocation never clears current cookie", async () => {
  globalThis.fetch = async (input) =>
    String(input).endsWith("/user") ? response(user) : response({ message: "unavailable" }, 503);
  const req = request("logout-all", { scope: "others" }, true, true);
  req.headers.set("Authorization", `Bearer ${token("aal2")}`);
  const result = await logout(req);
  assert.equal(result.status, 503);
  assert.equal(result.headers.get("set-cookie"), null);
});
test("pending MFA cannot revoke other sessions", async () => {
  globalThis.fetch = async (input) => {
    assert.ok(String(input).endsWith("/user"));
    return response(user);
  };
  const result = await logout(request("logout-all", { scope: "others" }, true, true));
  assert.equal(result.status, 403);
  assert.equal(result.headers.get("set-cookie"), null);
});
test("local logout deletes the session-bound device row", async () => {
  const deletes: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/logout?scope=local")) return new Response(null, { status: 204 });
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      deletes.push(url);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const req = request("logout", {}, true, true);
  req.headers.set("authorization", `Bearer ${token("aal1", sessionId)}`);
  assert.equal((await logout(req)).status, 200);
  assert.equal(deletes.length, 1);
  const params = new URL(firstUrl(deletes)).searchParams;
  assert.equal(params.get("user_id"), `eq.${userId}`);
  assert.equal(params.get("session_id"), `eq.${sessionId}`);
});
test("local logout without a session claim leaves legacy rows alone", async () => {
  let deletes = 0;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) deletes++;
    return new Response(null, { status: 204 });
  };
  assert.equal((await logout(request("logout", {}, true, true))).status, 200);
  assert.equal(deletes, 0);
});
test("sign out others deletes every other device row", async () => {
  const deletes: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/logout?scope=others")) return new Response(null, { status: 204 });
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      deletes.push(url);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const req = request("logout-all", { scope: "others" }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  assert.equal((await logout(req)).status, 200);
  assert.equal(deletes.length, 1);
  const params = new URL(firstUrl(deletes)).searchParams;
  assert.equal(params.get("user_id"), `eq.${userId}`);
  assert.equal(params.get("or"), `(session_id.is.null,session_id.neq.${sessionId})`);
});
test("sign out others without a session claim only drops unbound rows", async () => {
  const deletes: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/logout?scope=others")) return new Response(null, { status: 204 });
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      deletes.push(url);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const req = request("logout-all", { scope: "others" }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2")}`);
  assert.equal((await logout(req)).status, 200);
  const params = new URL(firstUrl(deletes)).searchParams;
  assert.equal(params.get("user_id"), `eq.${userId}`);
  assert.equal(params.get("session_id"), "is.null");
  assert.equal(params.has("or"), false);
});
test("global logout deletes all device rows and tolerates cleanup failure", async () => {
  const deletes: string[] = [];
  let failDelete = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/logout?scope=global")) return new Response(null, { status: 204 });
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "DELETE");
      deletes.push(url);
      return failDelete
        ? response({ message: "cleanup unavailable" }, 503)
        : new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const req = request("logout-all", { scope: "global" }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  assert.equal((await logout(req)).status, 200);
  const params = new URL(firstUrl(deletes)).searchParams;
  assert.equal(params.get("user_id"), `eq.${userId}`);
  assert.equal(params.has("session_id"), false);
  assert.equal(params.has("or"), false);
  failDelete = true;
  const retry = request("logout-all", { scope: "global" }, true, true);
  retry.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  const result = await logout(retry);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(deletes.length, 2);
});
test("revoke-device requires a valid device id", async () => {
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/user")) return response(user);
    throw new Error("must not reach device storage");
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const result = await revokeDevice(request("revoke-device", { device_id: "nope" }, true, true));
  assert.equal(result.status, 400);
  assert.deepEqual(await result.json(), { error: "invalid_request" });
});
test("revoke-device rejects AAL1 when a verified factor exists", async () => {
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/user")) return response(user);
    throw new Error("must not reach device storage");
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const result = await revokeDevice(
    request("revoke-device", { device_id: deviceRowId }, true, true),
  );
  assert.equal(result.status, 403);
  assert.deepEqual(await result.json(), { error: "mfa_required" });
});
test("revoke-device rejects legacy and missing rows", async () => {
  let patches = 0;
  let lookup: Array<{ id: string; session_id: string | null; revoked_at: string | null }> = [
    { id: deviceRowId, session_id: null, revoked_at: null },
  ];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "GET");
      assert.ok(url.includes(`id=eq.${deviceRowId}`));
      assert.ok(url.includes(`user_id=eq.${userId}`));
      return response(lookup);
    }
    if (init?.method === "PATCH") patches++;
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const target = () => {
    const req = request("revoke-device", { device_id: deviceRowId }, true, true);
    req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
    return revokeDevice(req);
  };
  const legacy = await target();
  assert.equal(legacy.status, 404);
  assert.deepEqual(await legacy.json(), { error: "device_not_found" });
  lookup = [];
  const missing = await target();
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: "device_not_found" });
  assert.equal(patches, 0);
});
test("revoke-device refuses to revoke the current session", async () => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      assert.equal(init?.method, "GET");
      return response([{ id: deviceRowId, session_id: sessionId, revoked_at: null }]);
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const req = request("revoke-device", { device_id: deviceRowId }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  const result = await revokeDevice(req);
  assert.equal(result.status, 409);
  assert.deepEqual(await result.json(), { error: "current_device" });
});
test("revoke-device tombstones every row of another session and drops push", async () => {
  const targetSession = "66666666-6666-4666-8666-666666666666";
  const captured: { updated: Record<string, unknown> | null } = { updated: null };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      if (init?.method === "GET")
        return response([{ id: deviceRowId, session_id: targetSession, revoked_at: null }]);
      assert.equal(init?.method, "PATCH");
      const params = new URL(url).searchParams;
      assert.equal(params.get("user_id"), `eq.${userId}`);
      assert.equal(params.get("session_id"), `eq.${targetSession}`);
      assert.equal(params.has("id"), false);
      captured.updated = JSON.parse(String(init?.body));
      return response([{ id: deviceRowId }]);
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const req = request("revoke-device", { device_id: deviceRowId }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  const result = await revokeDevice(req);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(captured.updated?.push_subscription, null);
  assert.equal(typeof captured.updated?.revoked_at, "string");
});
test("revoke-device reports a rebound session as gone", async () => {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      if (init?.method === "GET")
        return response([{ id: deviceRowId, session_id: "session-old", revoked_at: null }]);
      assert.equal(init?.method, "PATCH");
      return response([]);
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const req = request("revoke-device", { device_id: deviceRowId }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  const result = await revokeDevice(req);
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: "device_not_found" });
});
test("revoke-device stays idempotent and also covers live duplicates", async () => {
  let updates = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/user")) return response(user);
    if (url.includes("/rest/v1/devices")) {
      if (init?.method === "GET")
        return response([
          {
            id: deviceRowId,
            session_id: "66666666-6666-4666-8666-666666666666",
            revoked_at: new Date().toISOString(),
          },
        ]);
      updates++;
      return response([{ id: deviceRowId }, { id: "77777777-7777-4777-8777-777777777777" }]);
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const { default: revokeDevice } = await import("../netlify/functions/auth-revoke-device.ts");
  const req = request("revoke-device", { device_id: deviceRowId }, true, true);
  req.headers.set("authorization", `Bearer ${token("aal2", sessionId)}`);
  const result = await revokeDevice(req);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(updates, 1);
});
test("refresh registers a fingerprint without persisting tokens", async () => {
  let registered = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/token")) return response(session("aal2"));
    if (url.endsWith("/user")) return response(user);
    assert.ok(url.includes("/devices"));
    if (init?.method === "GET") return response([]);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.user_id, userId);
    assert.equal(body.device_fingerprint, challengeId);
    assert.equal(body.device_name, "Test browser");
    assert.equal(body.access_token, undefined);
    assert.equal(body.refresh_token, undefined);
    assert.ok(url.includes("on_conflict=user_id%2Cdevice_fingerprint"));
    registered = true;
    return response(null, 201);
  };
  assert.equal(
    (
      await refresh(
        request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
      )
    ).status,
    200,
  );
  assert.ok(registered);
});
test("refresh rejects a revoked device session and clears the rotated cookie", async () => {
  let logoutScope: string | null = null;
  let deleteUrl = "";
  let upserts = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1", "rotated-first", sessionId));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET")
        return response([{ id: deviceRowId, revoked_at: new Date().toISOString() }]);
      if (method === "DELETE") {
        deleteUrl = url;
        return new Response(null, { status: 204 });
      }
      if (method === "POST") {
        upserts++;
        return response(null, 201);
      }
    }
    if (url.includes("/logout?scope=")) {
      logoutScope = new URL(url).searchParams.get("scope");
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        `Bearer ${token("aal1", sessionId)}`,
      );
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh", { device_fingerprint: challengeId }));
  assert.equal(result.status, 401);
  assert.deepEqual(await result.json(), { error: "session_revoked" });
  const cookie = result.headers.get("set-cookie") ?? "";
  assert.ok(cookie.includes("Max-Age=0"));
  assert.ok(!cookie.includes("rotated-first"));
  assert.equal(logoutScope, "local");
  assert.ok(deleteUrl, "revoked session rows are cleaned up");
  const params = new URL(deleteUrl).searchParams;
  assert.equal(params.get("user_id"), `eq.${userId}`);
  assert.equal(params.get("session_id"), `eq.${sessionId}`);
  assert.equal(upserts, 0);
});
test("refresh blocks a session when any of its rows is tombstoned", async () => {
  let deleteUrl = "";
  let blockedLookup = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1", "rotated-first", sessionId));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET") {
        assert.ok(url.includes("revoked_at=not.is.null"));
        blockedLookup = true;
        return response([
          { id: deviceRowId, revoked_at: null },
          { id: "66666666-6666-4666-8666-666666666666", revoked_at: new Date().toISOString() },
        ]);
      }
      if (method === "DELETE") {
        deleteUrl = url;
        return new Response(null, { status: 204 });
      }
      throw new Error("blocked session must not register a device");
    }
    if (url.includes("/logout?scope=")) return new Response(null, { status: 204 });
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(request("refresh", { device_fingerprint: challengeId }));
  assert.equal(result.status, 401);
  assert.deepEqual(await result.json(), { error: "session_revoked" });
  const params = new URL(deleteUrl).searchParams;
  assert.equal(params.get("session_id"), `eq.${sessionId}`);
  assert.equal(blockedLookup, true);
});
test("refresh binds a new session and clears any previous revocation", async () => {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  let revocationLookup = false;
  let fingerprintLookup = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1", "rotated-first", sessionId));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET") {
        if (url.includes("session_id=eq.")) {
          revocationLookup = true;
          return response([]);
        }
        fingerprintLookup = true;
        return response([]);
      }
      if (method === "POST") {
        captured.body = JSON.parse(String(init?.body));
        return response(null, 201);
      }
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(
    request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
  );
  assert.equal(result.status, 200);
  assert.equal(revocationLookup, true);
  assert.equal(fingerprintLookup, true);
  assert.equal(captured.body?.session_id, sessionId);
  assert.equal(captured.body?.revoked_at, null);
});
test("refresh rebinds a fingerprint that now belongs to a new session", async () => {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1", "rotated-first", sessionId));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET")
        return response(
          url.includes("session_id=eq.")
            ? []
            : [{ id: deviceRowId, session_id: "99999999-9999-4999-8999-999999999999" }],
        );
      if (method === "POST") {
        captured.body = JSON.parse(String(init?.body));
        return response(null, 201);
      }
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(
    request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
  );
  assert.equal(result.status, 200);
  assert.equal(captured.body?.session_id, sessionId);
  assert.equal(captured.body?.revoked_at, null);
});
test("a legacy token never clears a bound row's tombstone", async () => {
  const captured: { patch: Record<string, unknown> | null } = { patch: null };
  let upserts = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1"));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET")
        return response([{ id: deviceRowId, session_id: "99999999-9999-4999-8999-999999999999" }]);
      if (method === "PATCH") {
        captured.patch = JSON.parse(String(init?.body));
        return response([{ id: deviceRowId }]);
      }
      if (method === "POST") {
        upserts++;
        return response(null, 201);
      }
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(
    request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
  );
  assert.equal(result.status, 200);
  assert.equal(captured.patch?.device_name, "Test browser");
  assert.equal(captured.patch && "revoked_at" in captured.patch, false);
  assert.equal(captured.patch && "session_id" in captured.patch, false);
  assert.equal(upserts, 0);
});
test("refresh in the same session never rewrites the revocation tombstone", async () => {
  const captured: { patch: Record<string, unknown> | null } = { patch: null };
  let upserts = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1", "rotated-first", sessionId));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET")
        return response(
          url.includes("session_id=eq.") ? [] : [{ id: deviceRowId, session_id: sessionId }],
        );
      if (method === "PATCH") {
        assert.ok(url.includes(`id=eq.${deviceRowId}`));
        captured.patch = JSON.parse(String(init?.body));
        return response([{ id: deviceRowId }]);
      }
      if (method === "POST") {
        upserts++;
        return response(null, 201);
      }
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(
    request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
  );
  assert.equal(result.status, 200);
  assert.equal(captured.patch?.device_name, "Test browser");
  assert.equal(captured.patch && "revoked_at" in captured.patch, false);
  assert.equal(captured.patch && "session_id" in captured.patch, false);
  assert.equal(upserts, 0);
});
test("refresh without a session claim skips the revocation lookup", async () => {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  let fingerprintLookup = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.includes("/token?")) return response(session("aal1"));
    if (url.endsWith("/user")) return response({ ...user, factors: [] });
    if (url.includes("/rest/v1/devices")) {
      if (method === "GET") {
        if (url.includes("session_id=eq."))
          throw new Error("legacy tokens must not query revocations");
        fingerprintLookup = true;
        return response([]);
      }
      if (method === "POST") {
        captured.body = JSON.parse(String(init?.body));
        return response(null, 201);
      }
    }
    throw new Error(`Unexpected mock path: ${url}`);
  };
  const result = await refresh(
    request("refresh", { device_fingerprint: challengeId, device_name: "Test browser" }),
  );
  assert.equal(result.status, 200);
  assert.equal(fingerprintLookup, true);
  assert.equal(captured.body && "session_id" in captured.body, false);
  assert.equal(captured.body?.revoked_at, null);
});
test("email change uses refreshed cookie session and returns only public session", async () => {
  let changed = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/token")) return response(session("aal2"));
    if (init?.method === "PUT") {
      assert.ok(url.includes("/user"));
      assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${token("aal2")}`);
      assert.equal(JSON.parse(String(init.body)).email, "new@example.test");
      assert.ok(url.includes("redirect_to="));
      changed = true;
      return response({ ...user, new_email: "new@example.test" });
    }
    return response(user);
  };
  const result = await refresh(
    request("refresh", { action: "change_email", email: "new@example.test" }),
  );
  assert.equal(result.status, 200);
  assert.ok(changed);
  assert.ok(result.headers.get("set-cookie")?.includes("rotated-first"));
  const body = await result.json();
  assert.equal(body.refresh_token, undefined);
  assert.equal(body.user.email, user.email);
});
test("pending MFA cannot change email", async () => {
  globalThis.fetch = async (input, init) => {
    assert.notEqual(init?.method, "PUT");
    return String(input).includes("/token") ? response(session()) : response(user);
  };
  assert.equal(
    (await refresh(request("refresh", { action: "change_email", email: "new@example.test" })))
      .status,
    403,
  );
});

test("login, signup and signed resend use the exact callback URL and a consumed destination cookie", async () => {
  const email = "redirect@example.test";
  const destination = "/chats?tab=media#last";
  for (const mode of ["login", "signup", "resend"] as const) {
    let requestedCallback = "";
    let verifier = "";
    let issuedAccessToken = "";
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/otp")) {
        requestedCallback = url.searchParams.get("redirect_to") ?? "";
        assert.equal(requestedCallback, "https://silverchat.test/api/auth/callback");
        assert.equal(new URL(requestedCallback).search, "");
        const body = JSON.parse(String(init?.body));
        assert.equal(body.create_user, mode !== "login");
        assert.equal(body.code_challenge_method, "s256");
        assert.deepEqual(body.gotrue_meta_security, { captcha_token: "verified" });
        return response({});
      }
      assert.equal(url.searchParams.get("grant_type"), "pkce");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.auth_code, "email-code");
      assert.equal(body.code_verifier, verifier);
      const issued = session();
      issuedAccessToken = issued.access_token;
      return response(issued);
    };
    const req = request("signin", {
      email,
      mode,
      redirect: destination,
      turnstileToken: "verified",
    });
    const grant = resendGrant(email);
    if (mode === "resend") req.headers.set("Cookie", `sb-resend=${encodeURIComponent(grant)}`);
    const sent = await signin(req, context);
    assert.equal(sent.status, 200);
    const cookies = sent.headers.getSetCookie();
    const destinationCookie = cookies.find((value) => value.startsWith(`${REDIRECT_COOKIE}=`));
    assert.ok(destinationCookie);
    assert.equal(parseCookies(destinationCookie)[REDIRECT_COOKIE], destination);
    for (const flag of ["Path=/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=600"])
      assert.ok(destinationCookie.includes(flag));
    const resendCookie = cookies.find((value) => value.startsWith("sb-resend="));
    if (mode === "signup")
      assert.ok(validResend(parseCookies(resendCookie ?? null)["sb-resend"], email));
    else assert.equal(resendCookie, undefined);
    const cookieHeader = cookies.map((value) => value.split(";")[0]).join("; ");
    const encodedVerifier = parseCookies(cookieHeader)["sb-pkce-code-verifier"] ?? "";
    assert.ok(encodedVerifier.startsWith("base64-"));
    verifier = JSON.parse(Buffer.from(encodedVerifier.slice(7), "base64url").toString());
    const result = await callback(
      new Request(`${requestedCallback}?code=email-code&redirect=/settings`, {
        headers: { Cookie: cookieHeader },
      }),
    );
    assert.equal(result.status, 303);
    const final = new URL(result.headers.get("location") ?? "");
    assert.equal(final.pathname, "/auth/post-login");
    assert.equal(final.searchParams.get("redirect"), destination);
    assert.equal(final.searchParams.get("at"), issuedAccessToken);
    assert.ok(result.headers.getSetCookie().includes(clearRedirectCookie()));
    assert.ok(
      result.headers
        .getSetCookie()
        .some((value) => value.startsWith("sb-refresh-token=rotated-first;")),
    );
  }
});
function clearRedirectCookie() {
  return buildSetCookie(REDIRECT_COOKIE, "", 0);
}
test("callback defaults missing, malformed or unsafe destination cookies to chats and ignores URL destinations", async () => {
  globalThis.fetch = async () => response(session());
  for (const value of [
    undefined,
    "",
    "%ZZ",
    encodeURIComponent("https://evil.test"),
    encodeURIComponent("//evil.test"),
    encodeURIComponent("/auth/login"),
    encodeURIComponent("/api/auth/logout"),
    encodeURIComponent("/chats\n"),
  ]) {
    const result = await callback(
      new Request(
        "https://silverchat.test/api/auth/callback?token_hash=test&type=email&redirect=/settings",
        {
          headers: value === undefined ? {} : { Cookie: `${REDIRECT_COOKIE}=${value}` },
        },
      ),
    );
    assert.equal(result.status, 303);
    assert.equal(
      new URL(result.headers.get("location") ?? "").searchParams.get("redirect"),
      "/chats",
    );
    assert.ok(result.headers.getSetCookie().includes(clearRedirectCookie()));
  }
});
test("callback clears the destination cookie for missing, invalid, expired and rejected requests", async () => {
  const cookie = `${REDIRECT_COOKIE}=${encodeURIComponent("/settings")}`;
  const cases = [
    { path: "", method: "GET", status: 303, error: "missing_token" },
    { path: "?token_hash=test&type=recovery", method: "GET", status: 303, error: "missing_token" },
    { path: "?token_hash=test&type=email", method: "GET", status: 303, error: "invalid_token" },
    { path: "?token_hash=expired&type=email", method: "GET", status: 303, error: "expired_token" },
    { path: "?code=test", method: "POST", status: 405, error: null },
    { path: "?code=test", method: "GET", status: 403, error: null, origin: "https://evil.test" },
  ];
  globalThis.fetch = async (_input, init) => {
    const result = response(
      {
        code:
          JSON.parse(String(init?.body)).token_hash === "expired" ? "otp_expired" : "otp_disabled",
        msg: "Invalid or expired token",
      },
      403,
    );
    result.headers.set("x-supabase-api-version", "2024-01-01");
    return result;
  };
  for (const sample of cases) {
    const result = await callback(
      new Request(`https://silverchat.test/api/auth/callback${sample.path}`, {
        method: sample.method,
        headers: { Cookie: cookie, ...(sample.origin ? { Origin: sample.origin } : {}) },
      }),
    );
    assert.equal(result.status, sample.status);
    if (sample.error)
      assert.equal(
        new URL(result.headers.get("location") ?? "").searchParams.get("code"),
        sample.error,
      );
    assert.ok(result.headers.getSetCookie().includes(clearRedirectCookie()));
    assert.equal(
      result.headers.getSetCookie().some((value) => value.startsWith("sb-refresh-token=")),
      false,
    );
    assert.equal(result.headers.get("cache-control"), "no-store");
  }
});
test("signin sanitizes an external destination before storing the cookie", async () => {
  globalThis.fetch = async (input) => {
    assert.equal(
      new URL(String(input)).searchParams.get("redirect_to"),
      "https://silverchat.test/api/auth/callback",
    );
    return response({});
  };
  const result = await signin(
    request("signin", {
      email: "person@example.test",
      redirect: "https://evil.test",
      turnstileToken: "verified",
    }),
    context,
  );
  const cookie = result.headers
    .getSetCookie()
    .find((value) => value.startsWith(`${REDIRECT_COOKIE}=`));
  assert.equal(parseCookies(cookie ?? null)[REDIRECT_COOKIE], "/chats");
});

test("signin validates optional language and forwards it in signInWithOtp metadata", async () => {
  let capturedLanguage: string | undefined;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { data?: { language?: string } };
    capturedLanguage = body.data?.language;
    return response({});
  };

  const invalid = await signin(
    request("signin", { email: "person@example.test", language: "fr" }),
    context,
  );
  assert.equal(invalid.status, 400);

  const valid = await signin(
    request("signin", {
      email: "person@example.test",
      mode: "signup",
      turnstileToken: "ok",
      language: "es",
    }),
    context,
  );
  assert.equal(valid.status, 200);
  assert.equal(capturedLanguage, "es");
});

test("callback redirects partial double-confirm email_change to pending confirmation page", async () => {
  globalThis.fetch = async () => response({ user, session: null });
  const result = await callback(
    new Request(
      "https://silverchat.test/api/auth/callback?token_hash=first-hash&type=email_change&next=%2Fsettings%2Faccount",
    ),
  );
  assert.equal(result.status, 303);
  const location = new URL(result.headers.get("location") ?? "");
  assert.equal(location.pathname, "/auth/email-change-pending");
  assert.equal(
    result.headers.getSetCookie().some((value) => value.startsWith("sb-refresh-token=")),
    false,
  );
});

test("callback honors safe next fallback for completed email_change when cookie is absent", async () => {
  globalThis.fetch = async () => response(session());
  const okRes = await callback(
    new Request(
      "https://silverchat.test/api/auth/callback?token_hash=second-hash&type=email_change&next=%2Fsettings%2Faccount",
    ),
  );
  assert.equal(okRes.status, 303);
  assert.equal(
    new URL(okRes.headers.get("location") ?? "").searchParams.get("redirect"),
    "/settings/account",
  );

  const unsafeRes = await callback(
    new Request(
      "https://silverchat.test/api/auth/callback?token_hash=second-hash&type=email_change&next=%2F%2Fevil.test",
    ),
  );
  assert.equal(unsafeRes.status, 303);
  assert.equal(
    new URL(unsafeRes.headers.get("location") ?? "").searchParams.get("redirect"),
    "/chats",
  );
});
