import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import {
  buildChildEnv,
  buildMagicLink,
  defaultReviewDir,
  formatStatus,
  PRODUCTION_REF,
  parseArgs,
  parseEnvFile,
  resolveUserEmail,
  STAGING_REF,
  TEST_TURNSTILE_SECRETS,
  validateReviewEnv,
} from "../scripts/review/config.ts";

test("defaultReviewDir keeps the review worktree outside the primary checkout", () => {
  assert.equal(
    defaultReviewDir(path.join("repo", "silverchat")),
    path.join("repo", "silverchat-review"),
  );
});

const validValues = {
  SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  VITE_SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_value",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_value",
  SUPABASE_SECRET_KEY: "sb_secret_test_value",
  VITE_TURNSTILE_SITE_KEY: "0x4AAAAAAG_test_site_key",
  SITE_URL: "http://localhost:8888",
  ALLOWED_ORIGINS: "http://localhost:8888",
  EMAIL_PROVIDER: "console",
  EMAIL_FROM: "SilverChat <noreply@example.test>",
};

const parsed = (values: Record<string, string>) => ({ values, duplicates: [] });

test("parseEnvFile handles comments, blanks, quotes, CRLF, and duplicate keys", () => {
  const result = parseEnvFile("\uFEFF# comment\r\nA=1\r\nB='two'\r\nC=\"three\"\r\nA=4\r\n");
  assert.deepEqual(result.values, { A: "4", B: "two", C: "three" });
  assert.deepEqual(result.duplicates, ["A"]);
});

test("a staging environment with new-format keys is accepted and local origins are forced", () => {
  const result = validateReviewEnv(parsed(validValues));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.env.supabaseUrl, `https://${STAGING_REF}.supabase.co`);
  assert.deepEqual(result.env.allowedOrigins, ["http://localhost:8888", "http://127.0.0.1:8888"]);
});

test("a Production URL, Production ref, duplicate key, or legacy key blocks the watcher", () => {
  const production = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co` }),
  );
  assert.equal(production.ok, false);
  if (production.ok) return;
  assert.match(production.errors.join("\n"), /staging/i);

  const legacyName = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_SERVICE_ROLE_KEY: "removed" }),
  );
  assert.equal(legacyName.ok, false);

  const legacyJwt = validateReviewEnv(parsed({ ...validValues, SUPABASE_URL: "eyJhbGciOi..." }));
  assert.equal(legacyJwt.ok, false);

  const duplicate = validateReviewEnv({
    values: validValues,
    duplicates: ["SUPABASE_URL"],
  });
  assert.equal(duplicate.ok, false);
});

test("publishable/secret formats must be new keys and must match", () => {
  const wrongPublishable = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOi..." }),
  );
  assert.equal(wrongPublishable.ok, false);

  const mismatched = validateReviewEnv(
    parsed({ ...validValues, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_other" }),
  );
  assert.equal(mismatched.ok, false);

  const wrongSecret = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_SECRET_KEY: "eyJhbGciOi..." }),
  );
  assert.equal(wrongSecret.ok, false);
});

test("a Turnstile secret in the site-key variable blocks the watcher", () => {
  const testTurnstileSecret = [...TEST_TURNSTILE_SECRETS][0];
  assert.ok(testTurnstileSecret);
  const testSecret = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: testTurnstileSecret }),
  );
  assert.equal(testSecret.ok, false);

  const secretShape = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: "a".repeat(35) }),
  );
  assert.equal(secretShape.ok, false);

  const testSite = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" }),
  );
  assert.equal(testSite.ok, true);
});

test("VAPID is optional; when present it must look like a base64url public key", () => {
  const absent = validateReviewEnv(parsed(validValues));
  assert.equal(absent.ok, true);
  if (!absent.ok) return;
  assert.equal(absent.env.vapidPublicKey, null);

  const invalid = validateReviewEnv(
    parsed({ ...validValues, VITE_VAPID_PUBLIC_KEY: "not-a-public-key" }),
  );
  assert.equal(invalid.ok, false);

  const valid = validateReviewEnv(
    parsed({ ...validValues, VITE_VAPID_PUBLIC_KEY: `B${"a".repeat(86)}` }),
  );
  assert.equal(valid.ok, true);
});

test("buildChildEnv forces local origins and drops Edge-only and legacy secrets", () => {
  const result = validateReviewEnv(parsed(validValues));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const child = buildChildEnv(result.env, {
    port: 8888,
    baseEnv: {
      PATH: "keep-me",
      SUPABASE_SERVICE_ROLE_KEY: "drop-me",
      RESEND_API_KEY: "drop-me",
      TURNSTILE_SECRET_KEY: "drop-me",
      VAPID_PRIVATE_KEY: "drop-me",
      SEND_EMAIL_HOOK_SECRET: "drop-me",
    },
  });
  assert.equal(child.PATH, "keep-me");
  assert.equal(child.SITE_URL, "http://localhost:8888");
  assert.match(child.ALLOWED_ORIGINS ?? "", /http:\/\/127\.0\.0\.1:8888/);
  assert.equal(child.EMAIL_PROVIDER, "console");
  assert.equal(child.BROWSER, "none");
  assert.equal(child.NODE_ENV, "production");
  for (const key of [
    "SUPABASE_SERVICE_ROLE_KEY",
    "RESEND_API_KEY",
    "TURNSTILE_SECRET_KEY",
    "VAPID_PRIVATE_KEY",
    "SEND_EMAIL_HOOK_SECRET",
  ]) {
    assert.equal(key in child, false, `${key} must not reach the child`);
  }
});

test("parseArgs maps every documented command and rejects invalid login users", () => {
  assert.deepEqual(parseArgs([]), { kind: "review", ref: null, port: 8888, open: true });
  assert.deepEqual(parseArgs(["main"]), {
    kind: "review",
    ref: "main",
    port: 8888,
    open: true,
  });
  assert.deepEqual(parseArgs(["--port", "8899", "main"]), {
    kind: "review",
    ref: "main",
    port: 8899,
    open: true,
  });
  assert.deepEqual(parseArgs(["--no-open", "main"]), {
    kind: "review",
    ref: "main",
    port: 8888,
    open: false,
  });
  assert.deepEqual(parseArgs(["status"]), { kind: "status", port: 8888 });
  assert.deepEqual(parseArgs(["stop"]), { kind: "stop", port: 8888 });
  assert.deepEqual(parseArgs(["login", "b"]), {
    kind: "login",
    user: "b",
    print: false,
    port: 8888,
  });
  assert.deepEqual(parseArgs(["login", "b", "--print"]), {
    kind: "login",
    user: "b",
    print: true,
    port: 8888,
  });
  assert.deepEqual(parseArgs(["--help"]), { kind: "help" });
  assert.equal(parseArgs(["login", "z"]).kind, "error");
  assert.equal(parseArgs(["login"]).kind, "error");
  assert.equal(parseArgs(["--unknown"]).kind, "error");
});

test("test users resolve to the documented Staging addresses", () => {
  assert.equal(resolveUserEmail("a"), "test-a+silverchat@example.com");
  assert.equal(resolveUserEmail("b"), "test-b+silverchat@example.com");
  assert.equal(resolveUserEmail("c"), "test-c+silverchat@example.com");
  assert.equal(resolveUserEmail("z"), null);
});

test("buildMagicLink encodes the token and targets the local callback", () => {
  assert.equal(
    buildMagicLink({ port: 8888, tokenHash: "abc+/=" }),
    "http://localhost:8888/api/auth/callback?token_hash=abc%2B%2F%3D&type=magiclink",
  );
});

test("formatStatus names the ref, short commit, state, and port", () => {
  const status = {
    state: "ready" as const,
    ref: "real-camera-capture",
    commit: "1234567890abcdef",
    message: "ok",
    port: 8888,
    updatedAt: "2026-12-10T00:00:00.000Z",
  };
  assert.match(formatStatus(status), /ready/);
  assert.match(formatStatus(status), /real-camera-capture/);
  assert.match(formatStatus(status), /1234567/);
  assert.match(formatStatus(status), /localhost:8888/);
  assert.match(
    formatStatus({ ...status, state: "failed", message: "build failed" }),
    /build failed/,
  );
});

test("any environment value containing the Production ref blocks the watcher", () => {
  const result = validateReviewEnv(
    parsed({ ...validValues, ALLOWED_ORIGINS: `https://${PRODUCTION_REF}.supabase.co` }),
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.errors.join("\n"), /Production project ref/);
});

test("Edge Function secrets are warned and stripped, not fatal", () => {
  const result = validateReviewEnv(
    parsed({
      ...validValues,
      VAPID_PRIVATE_KEY: "private",
      VAPID_SUBJECT: "mailto:noreply@example.test",
      PUSH_WEBHOOK_SECRET: "webhook",
      RESEND_API_KEY: "resend",
      SEND_EMAIL_HOOK_SECRET: "hook",
      TURNSTILE_SECRET_KEY: "turnstile",
    }),
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.warnings.join("\n"), /Edge Function secrets/);
});

test("--port rejects non-numeric values", () => {
  assert.equal(parseArgs(["--port", "8888x"]).kind, "error");
  assert.equal(parseArgs(["--port", "0"]).kind, "error");
  assert.equal(parseArgs(["--port", "65536"]).kind, "error");
});
