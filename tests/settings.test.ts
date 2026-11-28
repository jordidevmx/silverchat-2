import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cleanup from "../netlify/functions/cleanup-deleted-accounts.ts";
import {
  deriveSecuritySummary,
  factorSignatureOf,
  factorStateOf,
  securitySummaryKey,
} from "../src/features/settings/hooks/securitySummary.ts";
import { inAppNotification } from "../src/features/settings/notifications.ts";
import { AVATAR_GRADIENTS, getGradientForUser, getInitials } from "../src/lib/avatar.ts";
import { normalizeSocialLinks, socialHref } from "../src/lib/social-links.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-only";
const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
test("avatar uses the first SHA-256 byte, and Unicode-safe initials", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)));
  assert.deepEqual(await getGradientForUser(id), AVATAR_GRADIENTS[(hash[0] ?? 0) % 12]);
  assert.deepEqual(await getGradientForUser(id), await getGradientForUser(id));
  assert.equal(
    getInitials({ first_name: "Ada", last_name: "Lovelace", display_name: "", username: "" }),
    "AL",
  );
  assert.equal(getInitials({ first_name: "Ada", display_name: "", username: "" }), "AA");
  assert.equal(getInitials({ display_name: "Ángela María Ruiz", username: "" }), "ÁR");
  assert.equal(getInitials({ display_name: "", username: "jordi" }), "JO");
});
test("social fields accept arbitrary strings but render unsafe schemes inert", () => {
  const links = normalizeSocialLinks({
    twitter: " javascript:alert(1) ",
    discord: "a".repeat(600),
    custom: [
      null,
      { url: 22 },
      ...Array.from({ length: 25 }, () => ({ label: " hello ", url: " just text " })),
    ],
  });
  assert.equal(links.twitter, "javascript:alert(1)");
  assert.equal(links.discord?.length, 500);
  assert.equal(links.custom?.length, 20);
  assert.equal(links.custom?.[0]?.label, "hello");
  assert.equal(socialHref("javascript:alert(1)"), undefined);
  assert.equal(socialHref("data:text/html,hi"), undefined);
  assert.equal(socialHref("//example.test"), undefined);
  assert.equal(socialHref("https://example.test"), "https://example.test/");
});
test("in-app notification switches suppress notifications, sound and previews", () => {
  const on = {
    notifications_enabled: true,
    notification_sound_enabled: true,
    notification_previews_enabled: true,
  };
  assert.deepEqual(inAppNotification(on, "private text", "New message"), {
    text: "private text",
    sound: true,
  });
  assert.equal(
    inAppNotification({ ...on, notifications_enabled: false }, "private text", "New message"),
    null,
  );
  assert.deepEqual(
    inAppNotification(
      { ...on, notification_sound_enabled: false, notification_previews_enabled: false },
      "private text",
      "New message",
    ),
    { text: "New message", sound: false },
  );
});
test("cleanup removes tracked Storage objects before admin deletion and skips cancellation", async () => {
  let batches = 0;
  const deletes: string[] = [];
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    if (url.pathname.endsWith("/profiles") && !url.searchParams.has("id")) {
      batches++;
      return response(
        batches === 1
          ? [
              {
                id: "eeeeeeee-1111-4111-8111-111111111111",
                scheduled_deletion_at: "2000-01-01T00:00:00Z",
              },
              {
                id: "eeeeeeee-2222-4222-8222-222222222222",
                scheduled_deletion_at: "2000-01-01T00:00:00Z",
              },
            ]
          : [],
      );
    }
    if (url.pathname.endsWith("/profiles")) {
      if (url.searchParams.get("id")?.startsWith("gt.")) return response([]);
      return response({
        scheduled_deletion_at:
          url.searchParams.get("id") === "eq.eeeeeeee-2222-4222-8222-222222222222"
            ? null
            : "2000-01-01T00:00:00Z",
      });
    }
    if (url.pathname.endsWith("/file_uploads"))
      return response([
        { bucket: "avatars", path: "due/avatar.webp" },
        { bucket: "chat-backgrounds", path: "due/bg-1.webp" },
      ]);
    if (url.pathname.includes("/storage/")) return response([]);
    if (url.pathname.includes("/admin/users/")) {
      deletes.push(url.pathname);
      return response({ user: { id: "eeeeeeee-1111-4111-8111-111111111111" } });
    }
    throw new Error(`Unexpected mock route ${url.pathname}`);
  };
  const result = await cleanup();
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { total: 2, deleted: 1, failed: 0 });
  assert.equal(deletes.length, 1);
  assert.ok(deletes[0]?.endsWith("/eeeeeeee-1111-4111-8111-111111111111"));
  assert.ok(
    calls.indexOf("DELETE /storage/v1/object/avatars") <
      calls.indexOf("DELETE /auth/v1/admin/users/eeeeeeee-1111-4111-8111-111111111111"),
  );
  assert.ok(
    calls.indexOf("DELETE /storage/v1/object/chat-backgrounds") > -1 &&
      calls.indexOf("DELETE /storage/v1/object/chat-backgrounds") <
        calls.indexOf("DELETE /auth/v1/admin/users/eeeeeeee-1111-4111-8111-111111111111"),
  );
});
test("cleanup retains accounts for retry if Storage removal fails", async () => {
  let deletion = false;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/profiles")) {
      if (url.searchParams.get("id")?.startsWith("gt.")) return response([]);
      return response(
        url.searchParams.get("id")
          ? { scheduled_deletion_at: "2000-01-01T00:00:00Z" }
          : [
              {
                id: "eeeeeeee-1111-4111-8111-111111111111",
                scheduled_deletion_at: "2000-01-01T00:00:00Z",
              },
            ],
      );
    }
    if (url.pathname.endsWith("/file_uploads"))
      return response([{ bucket: "avatars", path: "due/avatar.webp" }]);
    if (url.pathname.includes("/storage/"))
      return response({ message: "storage unavailable" }, 503);
    deletion = true;
    throw new Error("Must not delete auth user");
  };
  const result = await cleanup();
  assert.equal(result.status, 500);
  assert.equal(deletion, false);
  assert.deepEqual(await result.json(), { total: 1, deleted: 0, failed: 1 });
});

const verifiedFactor = [{ id: "factor-a", factor_type: "totp", status: "verified" }];

test("security summary derives four indicators from fresh AAL2 counts", () => {
  const summary = deriveSecuritySummary({
    factorsState: "verified",
    assurance: "aal2",
    backupCount: 2,
    deviceCount: 3,
  });
  assert.deepEqual(
    [
      summary.twoFactor.value,
      summary.backupCodes.value,
      summary.email.value,
      summary.activeDevices.value,
    ],
    ["Enabled", "Saved", "Verified", "3"],
  );
  assert.equal(summary.unavailable, false);
});

test("security summary never claims disabled state when factors are unavailable", () => {
  assert.equal(factorStateOf(undefined), "unavailable");
  const summary = deriveSecuritySummary({ factorsState: "unavailable", assurance: "insufficient" });
  for (const indicator of [summary.twoFactor, summary.backupCodes, summary.activeDevices]) {
    assert.equal(indicator.status, "unavailable");
    assert.equal(indicator.value, "Not set up");
    assert.equal(indicator.status, "unavailable");
  }
  assert.equal(summary.unavailable, true);
});

test("verified factor with insufficient assurance keeps filtered counts untrusted", () => {
  const summary = deriveSecuritySummary({
    factorsState: "verified",
    assurance: "insufficient",
    backupCount: 0,
    deviceCount: 0,
  });
  assert.equal(summary.twoFactor.value, "Enabled");
  assert.equal(summary.backupCodes.value, "Not set up");
  assert.equal(summary.backupCodes.status, "unavailable");
  assert.equal(summary.activeDevices.value, "Not set up");
  assert.equal(summary.activeDevices.status, "unavailable");
  assert.equal(summary.unavailable, true);
});

test("omitted factor metadata at AAL2 keeps an authorized device count", () => {
  const summary = deriveSecuritySummary({
    factorsState: "unavailable",
    assurance: "aal2",
    deviceCount: 24,
  });
  assert.equal(summary.twoFactor.status, "unavailable");
  assert.equal(summary.backupCodes.status, "unavailable");
  assert.equal(summary.activeDevices.value, "24");
  assert.equal(summary.activeDevices.status, "neutral");
});

test("omitted factor metadata at AAL1 stays uncertain instead of trusting a filtered zero", () => {
  const summary = deriveSecuritySummary({
    factorsState: "unavailable",
    assurance: "insufficient",
    deviceCount: 0,
  });
  assert.equal(summary.activeDevices.value, "Not set up");
  assert.equal(summary.activeDevices.status, "unavailable");
});

test("no-2FA accounts keep their independent device count", () => {
  const summary = deriveSecuritySummary({
    factorsState: "none",
    assurance: "insufficient",
    deviceCount: 24,
  });
  assert.equal(summary.twoFactor.value, "Not enabled");
  assert.equal(summary.activeDevices.value, "24");
  assert.equal(summary.activeDevices.status, "neutral");
});

test("AAL2 with a verified factor keeps a real zero authoritative", () => {
  const summary = deriveSecuritySummary({
    factorsState: "verified",
    assurance: "aal2",
    backupCount: 1,
    deviceCount: 0,
  });
  assert.equal(summary.activeDevices.value, "0");
  assert.equal(summary.activeDevices.status, "neutral");
});

test("no verified factor yields Not enabled and Not set up without counts", () => {
  assert.equal(factorStateOf([]), "none");
  const summary = deriveSecuritySummary({
    factorsState: "none",
    assurance: "insufficient",
    deviceCount: 0,
  });
  assert.equal(summary.twoFactor.value, "Not enabled");
  assert.equal(summary.backupCodes.value, "Not set up");
  assert.equal(summary.activeDevices.value, "0");
  assert.equal(summary.unavailable, false);
});

test("failed counts never produce stale or authoritative values", () => {
  const summary = deriveSecuritySummary({
    factorsState: "verified",
    assurance: "aal2",
    failed: true,
  });
  assert.equal(summary.unavailable, true);
  assert.equal(summary.backupCodes.value, "Not set up");
  assert.equal(summary.backupCodes.status, "unavailable");
  assert.equal(summary.activeDevices.value, "Not set up");
  assert.equal(summary.activeDevices.status, "unavailable");
});

test("security summary key isolates users, factor versions and assurance", () => {
  const base = securitySummaryKey("user-a", factorSignatureOf(verifiedFactor), "aal2");
  assert.deepEqual(base, ["security-summary", "user-a", "verified:factor-a", "aal2"]);
  assert.notDeepEqual(base, securitySummaryKey("user-b", "verified:factor-a", "aal2"));
  assert.notDeepEqual(base, securitySummaryKey("user-a", "verified:factor-b", "aal2"));
  assert.notDeepEqual(base, securitySummaryKey("user-a", "verified:factor-a", "insufficient"));
});

test("summary reflects refreshed factor inputs without a reload", () => {
  const before = deriveSecuritySummary({ factorsState: "none", assurance: "aal2" });
  const after = deriveSecuritySummary({
    factorsState: factorStateOf(verifiedFactor),
    assurance: "aal2",
    backupCount: 1,
    deviceCount: 1,
  });
  assert.equal(before.twoFactor.value, "Not enabled");
  assert.equal(after.twoFactor.value, "Enabled");
  assert.equal(after.backupCodes.value, "Saved");
});
