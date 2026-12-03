import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  handleSupabaseSendEmailHook,
  verifyStandardWebhook,
} from "../server/email/supabase-hook.ts";
import type { EmailMessage, EmailProvider, Locale } from "../server/email/types.ts";

const RAW_KEY = Buffer.from("super-secret-hook-key-32-bytes!!").toString("base64");
const HOOK_SECRET = `v1,whsec_${RAW_KEY}`;
const SITE_URL = "https://silverchat.online";

function signPayload(
  rawBody: string,
  secret = HOOK_SECRET,
  timestamp = Math.floor(Date.now() / 1000),
  webhookId = "msg_test_1",
) {
  const base64Key = secret.replace(/^v1,whsec_/, "");
  const sig = createHmac("sha256", Buffer.from(base64Key, "base64"))
    .update(`${webhookId}.${timestamp}.${rawBody}`)
    .digest("base64");
  return {
    webhookId,
    timestamp: String(timestamp),
    signature: `v1,${sig}`,
  };
}

function makeSignedRequest(
  payload: unknown,
  overrides?: { secret?: string; timestamp?: number; signature?: string; method?: string },
) {
  const rawBody = JSON.stringify(payload);
  const signed = signPayload(rawBody, overrides?.secret ?? HOOK_SECRET, overrides?.timestamp);
  return new Request("https://silverchat.online/api/auth/send-email", {
    method: overrides?.method ?? "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": signed.webhookId,
      "webhook-timestamp": signed.timestamp,
      "webhook-signature": overrides?.signature ?? signed.signature,
    },
    body: overrides?.method === "GET" ? undefined : rawBody,
  });
}

function createMemoryProvider(shouldFail = false): {
  provider: EmailProvider;
  sent: EmailMessage[];
} {
  const sent: EmailMessage[] = [];
  return {
    sent,
    provider: {
      name: "memory",
      async send(message: EmailMessage) {
        if (shouldFail) throw new Error("upstream_down");
        sent.push(message);
        return { id: `mem_${sent.length}`, provider: "memory" };
      },
    },
  };
}

test("verifyStandardWebhook validates signatures, rotated keys, and replay window", () => {
  const body = JSON.stringify({ hello: "world" });
  const now = 1_700_000_000;
  const signed = signPayload(body, HOOK_SECRET, now);
  const headers = new Headers({
    "webhook-id": signed.webhookId,
    "webhook-timestamp": signed.timestamp,
    "webhook-signature": `v1,invalid_sig ${signed.signature}`,
  });

  assert.equal(verifyStandardWebhook(body, headers, HOOK_SECRET, now), true);
  assert.equal(verifyStandardWebhook(`${body} `, headers, HOOK_SECRET, now), false);
  assert.equal(verifyStandardWebhook(body, headers, HOOK_SECRET, now + 301), false);
  assert.equal(verifyStandardWebhook(body, headers, HOOK_SECRET, now - 301), false);
  assert.equal(verifyStandardWebhook(body, new Headers(), HOOK_SECRET, now), false);
});

test("handleSupabaseSendEmailHook rejects invalid method, invalid signature, and bad payload", async () => {
  const { provider } = createMemoryProvider();
  const deps = {
    hookSecret: HOOK_SECRET,
    siteUrl: SITE_URL,
    provider,
    resolveUserLocale: async (): Promise<Locale | null> => "en",
  };

  const getRes = await handleSupabaseSendEmailHook(
    new Request("https://silverchat.online/api/auth/send-email", { method: "GET" }),
    deps,
  );
  assert.equal(getRes.status, 405);

  const badSigRes = await handleSupabaseSendEmailHook(
    makeSignedRequest({ user: { id: "u1", email: "a@b.test" } }, { signature: "v1,bad" }),
    deps,
  );
  assert.equal(badSigRes.status, 401);

  const badBodyRes = await handleSupabaseSendEmailHook(
    makeSignedRequest({ user: { id: "u1" } }),
    deps,
  );
  assert.equal(badBodyRes.status, 400);
});

test("handleSupabaseSendEmailHook dispatches magiclink and signup with correct locale precedence", async () => {
  const { provider, sent } = createMemoryProvider();

  // Signup prefers user_metadata.language ("es") even if user_settings returns "en"
  const signupRes = await handleSupabaseSendEmailHook(
    makeSignedRequest({
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "new@example.test",
        user_metadata: { language: "es" },
      },
      email_data: {
        token: "123456",
        token_hash: "hash_signup_1",
        redirect_to: "https://silverchat.online/api/auth/callback",
        email_action_type: "signup",
        site_url: SITE_URL,
      },
    }),
    {
      hookSecret: HOOK_SECRET,
      siteUrl: SITE_URL,
      provider,
      resolveUserLocale: async () => "en",
    },
  );
  assert.equal(signupRes.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.to, "new@example.test");
  assert.ok(sent[0]?.html.includes('<html lang="es"'));
  assert.ok(
    sent[0]?.html.includes(
      "https://silverchat.online/api/auth/callback?token_hash=hash_signup_1&amp;type=signup",
    ),
  );

  // Magiclink prefers user_settings.language ("es") over user_metadata ("en")
  const magicRes = await handleSupabaseSendEmailHook(
    makeSignedRequest({
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "existing@example.test",
        user_metadata: { language: "en" },
      },
      email_data: {
        token: "654321",
        token_hash: "hash_magic_2",
        redirect_to: "https://silverchat.online/api/auth/callback",
        email_action_type: "magiclink",
        site_url: SITE_URL,
      },
    }),
    {
      hookSecret: HOOK_SECRET,
      siteUrl: SITE_URL,
      provider,
      resolveUserLocale: async () => "es",
    },
  );
  assert.equal(magicRes.status, 200);
  assert.equal(sent.length, 2);
  assert.ok(sent[1]?.html.includes('<html lang="es"'));
  assert.ok(
    sent[1]?.text.includes(
      "https://silverchat.online/api/auth/callback?token_hash=hash_magic_2&type=magiclink",
    ),
  );
});

test("handleSupabaseSendEmailHook maps inverted email_change tokens and security notifications", async () => {
  const { provider, sent } = createMemoryProvider();
  const deps = {
    hookSecret: HOOK_SECRET,
    siteUrl: SITE_URL,
    provider,
    resolveUserLocale: async (): Promise<Locale | null> => "en",
  };

  // Double-confirm email_change: token_hash_new -> user.email, token_hash -> user.new_email
  const changeRes = await handleSupabaseSendEmailHook(
    makeSignedRequest({
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "current@example.test",
        new_email: "next@example.test",
      },
      email_data: {
        token: "111111",
        token_hash: "hash_for_new_email",
        token_new: "222222",
        token_hash_new: "hash_for_current_email",
        email_action_type: "email_change",
        redirect_to: "https://silverchat.online/api/auth/callback?redirect=/settings/account",
        site_url: SITE_URL,
      },
    }),
    deps,
  );
  assert.equal(changeRes.status, 200);
  assert.equal(sent.length, 2);
  assert.equal(sent[0]?.to, "current@example.test");
  assert.ok(
    sent[0]?.text.includes(
      "https://silverchat.online/api/auth/callback?token_hash=hash_for_current_email&type=email_change&next=%2Fsettings%2Faccount",
    ),
  );
  assert.equal(sent[1]?.to, "next@example.test");
  assert.ok(
    sent[1]?.text.includes(
      "https://silverchat.online/api/auth/callback?token_hash=hash_for_new_email&type=email_change&next=%2Fsettings%2Faccount",
    ),
  );

  // Security notifications + unknown action fallback
  for (const actionType of [
    "reauthentication",
    "email_changed_notification",
    "mfa_factor_enrolled_notification",
    "mfa_factor_unenrolled_notification",
    "some_future_notification",
  ]) {
    const res = await handleSupabaseSendEmailHook(
      makeSignedRequest({
        user: { id: "11111111-1111-4111-8111-111111111111", email: "current@example.test" },
        email_data: {
          token: "987654",
          token_hash: "unused_hash",
          old_email: "previous@example.test",
          email_action_type: actionType,
        },
      }),
      deps,
    );
    assert.equal(res.status, 200, actionType);
  }
  assert.equal(sent.length, 7);
  assert.ok(sent[2]?.text.includes("987654"));
  assert.ok(sent[3]?.text.includes("https://silverchat.online/settings/account"));
  assert.ok(sent[3]?.text.includes("Current email: previous@example.test"));
  assert.ok(sent[3]?.text.includes("New email: current@example.test"));
  assert.ok(sent[4]?.text.includes("https://silverchat.online/settings/security"));
  assert.ok(sent[5]?.text.includes("https://silverchat.online/settings/security"));
  assert.ok(sent[6]?.text.includes("some_future_notification"));
});

test("handleSupabaseSendEmailHook returns 500 when provider delivery fails", async () => {
  const { provider } = createMemoryProvider(true);
  const res = await handleSupabaseSendEmailHook(
    makeSignedRequest({
      user: { id: "u1", email: "a@b.test" },
      email_data: {
        token: "123456",
        token_hash: "tok",
        email_action_type: "magiclink",
      },
    }),
    {
      hookSecret: HOOK_SECRET,
      siteUrl: SITE_URL,
      provider,
      resolveUserLocale: async () => "en",
    },
  );
  assert.equal(res.status, 500);
});
