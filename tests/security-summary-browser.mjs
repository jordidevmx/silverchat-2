// Real Chromium interaction with mocked Supabase/BFF boundaries; never changes remote accounts.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
const failPublicProfile = true;
page.on("pageerror", (e) => errors.push(e.message));
const id = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const makeJwt = (userId, aal) =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: userId, aal, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.signature`;
const user = {
  id,
  email: "alice@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};
const profile = {
  id,
  username: "alice",
  display_name: "Alice Rivera",
  first_name: "Alice",
  last_name: "Rivera",
  bio: "A little more space for good conversations.",
  avatar_url: null,
  social_links: {},
  scheduled_deletion_at: null,
  username_changed_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  last_seen_at: null,
};
const other = {
  ...profile,
  id: otherId,
  username: "bob",
  display_name: "Bob Stone",
  first_name: null,
  last_name: null,
  avatar_url: null,
};
const otherUser = { ...user, id: otherId, email: "bob@example.test", factors: [] };
const settings = {
  user_id: id,
  theme: "light",
  accent: "blue",
  language: "en",
  notifications_enabled: true,
  notification_sound_enabled: true,
  notification_previews_enabled: true,
  read_receipts_enabled: true,
  presence_visible: true,
  profile_photo_visibility: "everyone",
  profile_photo_exclusions: [],
  story_visibility: "contacts",
  story_exclusions: [],
};
let fingerprint = null;
let _logoutScope = null;
let _changedEmail = null;
let blocked = true;
const failSettings = false;
const uploads = [];
const removed = [];
const patches = [];
const fileUrl = "";
const settingsGate = null;
const unblockGate = null;
const failUnblock = false;
const failCleanup = false;
let failBackupInsert = false;
const enrollmentAal = "aal2";
let authUserGate = null;
let sessionAal = "aal2";
let backupRowCount = 0;
let deviceRowCount = 1;
const failCounts = false;
let useOtherUser = false;
let countFailureMode = "none";
let exposeCountHeader = true;
let deviceTotalOverride = null;
let lastAuthUser = null;
let lastJwtSub = null;
const observedCountUserIds = [];
const backupWrites = [];
let _replacementHashes = [];
let _requestedUser = null;
const reports = [];
const blockCalls = [];
const fulfill = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
await page.route("**/api/auth/**", async (route) => {
  const path = new URL(route.request().url()).pathname;
  const body = route.request().postDataJSON() ?? {};
  if (path.endsWith("/refresh")) {
    fingerprint = body.device_fingerprint;
    assert.match(fingerprint, /^[a-f0-9-]{36}$/i);
    if (body.action === "change_email") _changedEmail = body.email;
    if (body.totp_code && !body.action && enrollmentAal === "aal2")
      user.factors = [
        {
          id: "factor-test",
          factor_type: "totp",
          status: "verified",
          friendly_name: "Test authenticator",
        },
      ];
    if (body.action === "disable") user.factors = [];
    if (body.action === "replace_backups") _replacementHashes = body.backup_hashes;
    const currentUser = useOtherUser ? otherUser : user;
    const aal = body.totp_code && !body.action ? enrollmentAal : sessionAal;
    lastAuthUser = currentUser;
    lastJwtSub = currentUser.id;
    return fulfill(route, {
      ...(body.action === "enroll"
        ? {
            enrollment: {
              id: "factor-test",
              totp: {
                qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>',
                secret: "DEMOONLY",
              },
            },
          }
        : {}),
      accessToken: makeJwt(currentUser.id, aal),
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: currentUser,
      aal,
      mfaRequired: false,
      factorId: null,
      mfaChallengeId: null,
    });
  }
  if (path.endsWith("/logout-all") || path.endsWith("/logout")) {
    _logoutScope = body.scope;
    return fulfill(route, { ok: true });
  }
  throw new Error(`Unmocked auth ${path}`);
});
await page.route("https://supabase.test/**", async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();
  if (path.endsWith("/user")) {
    if (authUserGate) await authUserGate;
    return fulfill(route, useOtherUser ? otherUser : user);
  }
  if (path.endsWith("/profiles")) {
    if (method === "PATCH") {
      const body = request.postDataJSON();
      if (body.username && body.username !== profile.username)
        profile.username_changed_at = new Date().toISOString();
      Object.assign(profile, body);
    }
    return fulfill(route, profile);
  }
  if (path.endsWith("/user_settings")) {
    if (method === "PATCH") {
      if (settingsGate) await settingsGate;
      if (failSettings) return fulfill(route, { message: "offline" }, 503);
      Object.assign(settings, request.postDataJSON());
      patches.push(request.postDataJSON());
    }
    return fulfill(route, settings);
  }
  if (path.endsWith("/profiles_visible") || path.endsWith("/rpc/read_profiles_visible")) {
    if (url.searchParams.get("username") === "eq.hidden") return fulfill(route, []);
    if (url.searchParams.get("username") === "eq.retry_profile" && failPublicProfile)
      return fulfill(route, { code: "42501", message: "not available" }, 403);
    if (url.searchParams.has("neq") || url.searchParams.get("id")?.startsWith("neq."))
      return fulfill(route, []);
    if (url.searchParams.get("username") === "eq.bob") return fulfill(route, [other]);
    if (url.searchParams.has("username")) return fulfill(route, [profile]);
    return fulfill(route, [other]);
  }
  if (path.endsWith("/profiles_blocked"))
    return fulfill(
      route,
      blocked ? [{ id: otherId, username: "bob", display_name: "Bob Stone" }] : [],
    );
  if (path.endsWith("/reports")) {
    reports.push(request.postDataJSON());
    return fulfill(route, null, 201);
  }
  if (path.endsWith("/user_blocks")) {
    if (method === "GET") return fulfill(route, blocked ? [{ blocked_id: otherId }] : []);
    if (method === "POST") blockCalls.push(request.postDataJSON());
    if (method === "DELETE") {
      if (unblockGate) await unblockGate;
      if (failUnblock) return fulfill(route, { message: "Could not unblock — test rollback" }, 503);
    }
    blocked = method !== "DELETE";
    return fulfill(route, []);
  }
  if (path.endsWith("/two_factor_backup_codes")) {
    if (request.method() === "POST") backupWrites.push(request.postDataJSON());
    if (request.method() === "HEAD" || request.method() === "GET") {
      observedCountUserIds.push(url.searchParams.get("user_id"));
      if (countFailureMode === "http400") return fulfill(route, { message: "count_failed" }, 400);
      if (countFailureMode === "http503" || failCounts)
        return fulfill(route, { message: "Count unavailable" }, 503);
      const rows = Array.from({ length: backupRowCount }, (_, index) => ({ id: `code-${index}` }));
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: exposeCountHeader
          ? {
              "access-control-expose-headers": "content-range",
              "content-range": `0-${Math.max(backupRowCount - 1, 0)}/${backupRowCount}`,
            }
          : {},
        body: JSON.stringify(rows),
      });
    }
    return failBackupInsert
      ? fulfill(route, { message: "Backup storage unavailable" }, 503)
      : fulfill(route, []);
  }
  if (path.endsWith("/devices")) {
    if (request.method() === "HEAD" || url.searchParams.get("select") === "id") {
      observedCountUserIds.push(url.searchParams.get("user_id"));
      if (countFailureMode === "http400") return fulfill(route, { message: "count_failed" }, 400);
      if (countFailureMode === "http503" || failCounts)
        return fulfill(route, { message: "Count unavailable" }, 503);
      const rows = Array.from({ length: deviceRowCount }, (_, index) => ({
        id: `device-${index}`,
      }));
      const total = deviceTotalOverride ?? deviceRowCount;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: exposeCountHeader
          ? {
              "access-control-expose-headers": "content-range",
              "content-range": `0-${Math.max(total - 1, 0)}/${total}`,
            }
          : {},
        body: JSON.stringify(rows),
      });
    }
    return fulfill(route, [
      {
        id: "device",
        user_id: id,
        device_name: "Linux",
        device_fingerprint: fingerprint,
        last_active_at: new Date().toISOString(),
      },
    ]);
  }
  if (path.endsWith("/chats") || path.endsWith("/messages")) return fulfill(route, []);
  if (path.endsWith("/chat_requests")) return fulfill(route, []);
  if (path.endsWith("/chat_members") && url.searchParams.get("select")?.includes("chat:chats"))
    return fulfill(route, []);
  if (path.endsWith("/chat_members"))
    return fulfill(
      route,
      url.searchParams.get("select")?.includes("chats")
        ? [{ chat_id: "chat", chats: { type: "direct", status: "active" } }]
        : [{ user_id: otherId }],
    );
  if (path.endsWith("/file_uploads")) {
    if (method === "POST") {
      const row = request.postDataJSON();
      uploads.push(row);
      return fulfill(route, []);
    }
    if (method === "PATCH") {
      const row = uploads.find((v) => `eq.${v.id}` === url.searchParams.get("id"));
      if (row) Object.assign(row, request.postDataJSON());
      return fulfill(route, []);
    }
    if (method === "DELETE") return fulfill(route, []);
    return fulfill(
      route,
      uploads.filter((v) => v.status === "completed"),
    );
  }
  if (path.endsWith("/app_config"))
    return fulfill(route, {
      value: { image: 10485760, video: 104857600, audio: 20971520, document: 52428800 },
    });
  if (path.endsWith("/rpc/get_my_storage_usage"))
    return fulfill(
      route,
      uploads.filter((v) => v.status === "completed").reduce((sum, v) => sum + v.size_bytes, 0),
    );
  if (path.endsWith("/rpc/schedule_account_deletion")) {
    profile.scheduled_deletion_at = new Date(Date.now() + 30 * 86400000).toISOString();
    return fulfill(route, profile.scheduled_deletion_at);
  }
  if (path.endsWith("/rpc/cancel_account_deletion")) {
    profile.scheduled_deletion_at = null;
    return fulfill(route, null);
  }
  if (path.endsWith("/rpc/create_direct_chat_request")) {
    assert.equal(request.postDataJSON().p_initial_content, "");
    _requestedUser = request.postDataJSON().p_target_user_id;
    return fulfill(route, "33333333-3333-4333-8333-333333333333");
  }
  if (path.includes("/storage/v1/object/sign/") && method === "POST")
    return fulfill(route, { signedURL: "/object/sign/avatars/image?token=test" });
  if (path.includes("/storage/v1/object/sign/") && method === "GET")
    return route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(fileUrl.split(",")[1], "base64"),
    });
  if (path === "/storage/v1/object/avatars" && method === "DELETE") {
    if (failCleanup) return fulfill(route, { message: "Cleanup unavailable" }, 503);
    removed.push(...request.postDataJSON().prefixes);
    return fulfill(route, []);
  }
  if (path.includes("/storage/v1/object/avatars/") && method === "POST")
    return fulfill(route, { Key: path.split("/object/")[1] });
  throw new Error(`Unmocked data ${method} ${path}`);
});
const visit = async (path, title) => {
  await page.goto(`${process.env.UI_BASE_URL ?? "http://127.0.0.1:5173"}${path}`);
  await page.getByRole("heading", { name: title, exact: true }).first().waitFor();
};
const _assertProfilePhotoTriggerLayout = async (widthLabel) => {
  const avatarTrigger = page.getByRole("button", { name: "Change photo", exact: true });
  const triggerBox = await avatarTrigger.boundingBox();
  const avatarBox = await avatarTrigger.locator('[data-slot="avatar"]').boundingBox();
  const labelBox = await avatarTrigger.getByText("Change photo", { exact: true }).boundingBox();
  const formBox = await page.locator(".settings-form.settings-card").boundingBox();
  assert.ok(triggerBox && avatarBox && labelBox && formBox, "Profile photo trigger boxes exist");
  assert.ok(
    triggerBox.height >= 130,
    `Profile photo trigger must wrap avatar and label at ${widthLabel} (got ${triggerBox.height}px)`,
  );
  assert.ok(
    avatarBox.y >= triggerBox.y - 1 &&
      labelBox.y + labelBox.height <= triggerBox.y + triggerBox.height + 1,
    `Avatar and label must fit inside trigger box at ${widthLabel}`,
  );
  assert.ok(
    formBox.y - (triggerBox.y + triggerBox.height) >= 16 &&
      formBox.y - (labelBox.y + labelBox.height) >= 16,
    `Profile photo trigger and label must clear form card at ${widthLabel} (gap=${Math.round(formBox.y - (labelBox.y + labelBox.height))}px)`,
  );
  return avatarTrigger;
};

// Focused TASK-016 cases: mocked Supabase/BFF boundaries only; no remote account changes.
await visit("/settings/security", "Security");
const summary = page.locator(".security-summary");
const verify = async () => {
  await page.getByLabel("Digit 1", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verify and continue", exact: true }).click();
};

await summary.getByText("Not enabled", { exact: true }).waitFor();
await summary.getByText("Not set up", { exact: true }).waitFor();
console.log("PASS baseline summary with no 2FA");

user.factors = [{ id: "factor-a", factor_type: "totp", status: "verified" }];
sessionAal = "aal1";
backupRowCount = 0;
deviceRowCount = 0;
await page.reload();
await summary.getByText("Unavailable", { exact: true }).first().waitFor();
assert.equal(await summary.getByText("Not set up", { exact: true }).count(), 0);
assert.equal(await summary.getByText("0", { exact: true }).count(), 0);
console.log("PASS AAL1 filtered zero counts render Unavailable, never zero or Not set up");

sessionAal = "aal2";
backupRowCount = 2;
deviceRowCount = 3;
await page.reload();
await summary.getByText("Saved", { exact: true }).waitFor();
assert.equal(await summary.getByText("3", { exact: true }).count(), 1);
console.log("PASS AAL2 counts render Saved and the active device count");

countFailureMode = "http400";
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.getByText("Something went wrong. Please try again.").waitFor({ timeout: 20000 });
assert.equal(await summary.getByText("Saved", { exact: true }).count(), 0);
assert.equal(await summary.getByText("3", { exact: true }).count(), 0);
assert.equal(await summary.getByRole("list").count(), 0);
countFailureMode = "none";
await summary.getByRole("button", { name: "Try again" }).click();
await summary.getByText("Saved", { exact: true }).waitFor();
await summary.getByText("3", { exact: true }).waitFor();
console.log("PASS failed same-key refetch hides stale indicators and real retry recovers");

deviceRowCount = 1;
deviceTotalOverride = 1501;
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.getByText("1501", { exact: true }).waitFor();
assert.equal(await summary.getByText("1", { exact: true }).count(), 0);
deviceTotalOverride = null;
console.log("PASS exact total 1501 is used instead of one returned row");

exposeCountHeader = false;
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.getByText("Unavailable", { exact: true }).first().waitFor();
assert.equal(await summary.getByText("1501", { exact: true }).count(), 0);
exposeCountHeader = true;
console.log("PASS missing exact count header is Unavailable, not a partial length");

let releaseAuthUser;
authUserGate = new Promise((resolve) => {
  releaseAuthUser = resolve;
});
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
await page.getByText("Two-factor authentication is disabled.").waitFor();
assert.match(await summary.textContent(), /Enabled/, "stale factor kept until auth hydration");
releaseAuthUser();
authUserGate = null;
await summary.getByText("Not enabled", { exact: true }).waitFor();
console.log("PASS delayed auth-user hydration refreshes the summary without reload");

failBackupInsert = true;
backupRowCount = 0;
await page.getByRole("button", { name: "Enable 2FA", exact: true }).click();
await verify();
await page.getByText(/backup codes couldn’t be saved/).waitFor();
await summary.getByText("Enabled", { exact: true }).waitFor();
await summary.getByText("Not set up", { exact: true }).waitFor();
assert.equal(await summary.getByText("Saved", { exact: true }).count(), 0);
failBackupInsert = false;
console.log("PASS failed backup insert shows Enabled + Not set up, never Saved");

await summary.getByRole("link", { name: "Active devices" }).click();
await page.getByRole("heading", { name: "Devices", exact: true }).waitFor();
await visit("/settings/security", "Security");
await summary.getByRole("link", { name: "Change email" }).click();
await page.getByRole("heading", { name: "Account", exact: true }).waitFor();
await visit("/settings/security", "Security");
console.log("PASS both Manage links reach devices and account");

user.factors = [];
otherUser.factors = [];
sessionAal = "aal2";
backupRowCount = 0;
deviceRowCount = 1;
useOtherUser = true;
observedCountUserIds.length = 0;
await page.reload();
await summary.getByText("Not enabled", { exact: true }).waitFor();
assert.equal(lastAuthUser?.id, otherId);
assert.equal(lastJwtSub, otherId);
assert.ok(observedCountUserIds.length > 0, "count requests were observed after the user switch");
assert.ok(
  observedCountUserIds.every((value) => value === `eq.${otherId}`),
  `all counts must be scoped to the current user: ${JSON.stringify(observedCountUserIds)}`,
);
assert.equal(await summary.getByText("Saved", { exact: true }).count(), 0);
useOtherUser = false;
console.log("PASS user switch keeps JWT/session/count filters consistent and drops prior values");

assert.deepEqual(errors, []);
await browser.close();
