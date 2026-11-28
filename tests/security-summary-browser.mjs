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
let failDisable = false;
let countFailureMode = "none";
let exposeCountHeader = true;
let deviceTotalOverride = null;
let deviceFilteredByMfa = false;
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
    if (body.action === "disable" && failDisable)
      return fulfill(route, { error: "invalid_totp" }, 400);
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
      const rows = deviceFilteredByMfa
        ? []
        : Array.from({ length: deviceRowCount }, (_, index) => ({
            id: `device-${index}`,
          }));
      const total = deviceFilteredByMfa ? 0 : (deviceTotalOverride ?? deviceRowCount);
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
const assertSummaryLayout = async (widthLabel) => {
  const rows = await page.locator(".security-summary-row").evaluateAll((elements) =>
    elements.map((row) => {
      const card = row.closest(".security-summary").getBoundingClientRect();
      const label = row.querySelector(".security-summary-label").getBoundingClientRect();
      const detail = row
        .querySelector(".security-summary-value, .security-summary-manage")
        .getBoundingClientRect();
      const trailing = row.querySelector(".security-summary-trailing").getBoundingClientRect();
      return {
        separated: detail.left >= label.right - 1 || detail.top >= label.bottom - 1,
        inside: label.left >= card.left - 1 && trailing.right <= card.right + 1,
      };
    }),
  );
  assert.equal(rows.length, 4);
  assert.ok(
    rows.every((item) => item.separated && item.inside),
    `summary rows must stay separated and inside the card at ${widthLabel}: ${JSON.stringify(rows)}`,
  );
};
const verify = async () => {
  await page.getByLabel("Digit 1", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verify and continue", exact: true }).click();
};

await summary.getByText("Not enabled", { exact: true }).waitFor();
await summary.getByText("Not set up", { exact: true }).waitFor();
console.log("PASS baseline summary with no 2FA");

// D01: an account without 2FA keeps its independently authorized device count.
deviceRowCount = 24;
observedCountUserIds.length = 0;
await page.reload();
await summary.getByText("Not enabled", { exact: true }).waitFor();
const noFactorBadge = summary.locator('.security-summary-status[data-count="true"]');
await noFactorBadge.waitFor();
assert.equal(await noFactorBadge.textContent(), "24");
assert.ok(
  observedCountUserIds.includes(`eq.${id}`),
  "device count request must run without 2FA setup",
);
console.log("PASS no-2FA accounts keep the authorized device count independent of setup");

// D01: omitted factor metadata must not suppress the same authorized count.
delete user.factors;
observedCountUserIds.length = 0;
await page.reload();
await noFactorBadge.waitFor();
assert.equal(await noFactorBadge.textContent(), "24");
assert.ok(
  observedCountUserIds.includes(`eq.${id}`),
  "device count request must run when factor metadata is omitted",
);
user.factors = [];
deviceRowCount = 1;
console.log("PASS omitted factor metadata at AAL2 keeps the authorized device count");

user.factors = [{ id: "factor-a", factor_type: "totp", status: "verified" }];
sessionAal = "aal1";
backupRowCount = 0;
deviceRowCount = 24;
// The restrictive MFA policy filters all owned device rows at AAL1, so the
// exact-count response is zero even though real rows exist.
deviceFilteredByMfa = true;
observedCountUserIds.length = 0;
await page.reload();
await summary.locator('.security-summary-status[data-status="unavailable"]').first().waitFor();
assert.equal(
  await summary.locator('.security-summary-status[data-status="unavailable"]').count(),
  2,
);
assert.equal(await summary.getByText("0", { exact: true }).count(), 0);
assert.equal(await summary.getByText("24", { exact: true }).count(), 0);
assert.ok(
  observedCountUserIds.includes(`eq.${id}`),
  "device count request must still run under restrictive AAL1 filtering",
);
console.log("PASS verified factor at AAL1 never presents a filtered zero as the device total");

sessionAal = "aal2";
backupRowCount = 2;
deviceFilteredByMfa = false;
await page.reload();
await summary.getByText("Saved", { exact: true }).waitFor();
assert.equal(
  await summary.locator('.security-summary-status[data-count="true"]').textContent(),
  "24",
);
console.log("PASS AAL2 restores the exact authorized device count");

countFailureMode = "http400";
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.getByText("Something went wrong. Please try again.").waitFor({ timeout: 20000 });
assert.equal(await summary.getByText("Saved", { exact: true }).count(), 0);
assert.equal(await summary.getByText("24", { exact: true }).count(), 0);
assert.equal(await summary.getByRole("list").count(), 0);
countFailureMode = "none";
await summary.getByRole("button", { name: "Try again" }).click();
await summary.getByText("Saved", { exact: true }).waitFor();
await summary.getByText("24", { exact: true }).first().waitFor();
console.log("PASS failed same-key refetch hides stale indicators and real retry recovers");

deviceRowCount = 1;
deviceTotalOverride = 1501;
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.getByText("1501", { exact: true }).first().waitFor();
assert.equal(await summary.getByText("1", { exact: true }).count(), 0);
deviceTotalOverride = null;
console.log("PASS exact total 1501 is used instead of one returned row");

exposeCountHeader = false;
await page.evaluate(() => window.dispatchEvent(new Event("online")));
await summary.locator('.security-summary-status[data-status="unavailable"]').first().waitFor();
assert.equal(await summary.getByText("1501", { exact: true }).count(), 0);
exposeCountHeader = true;
console.log("PASS missing exact count header stays internal-unknown with Not set up copy");

let releaseAuthUser;
authUserGate = new Promise((resolve) => {
  releaseAuthUser = resolve;
});
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
await page
  .locator(".security-card p[role='status']")
  .getByText("Two-factor authentication is disabled.")
  .waitFor();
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

await summary.locator(".security-summary-row").nth(3).click();
await page.getByRole("heading", { name: "Devices", exact: true }).waitFor();
await visit("/settings/security", "Security");
await summary.locator(".security-summary-row").nth(2).click();
await page.getByRole("heading", { name: "Account", exact: true }).waitFor();
await visit("/settings/security", "Security");
console.log("PASS summary rows reach devices and account");

user.factors = [];
otherUser.factors = [];
sessionAal = "aal2";
backupRowCount = 0;
deviceRowCount = 1;
useOtherUser = true;
await page.reload();
observedCountUserIds.length = 0;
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

await page.setViewportSize({ width: 375, height: 812 });
await visit("/settings/security", "Security");
await page.locator(".security-summary-row").first().waitFor();
await assertSummaryLayout("375px");
await page.screenshot({ path: "/tmp/opencode/task016-security-375.png", fullPage: true });
await page.setViewportSize({ width: 768, height: 1024 });
await assertSummaryLayout("768px");
console.log(
  "PASS responsive summary rows keep labels, values and links separated at 375px and 768px",
);

await page.setViewportSize({ width: 1280, height: 900 });
await page.locator(".settings-sidebar").getByRole("link", { name: "Appearance" }).click();
await page.getByLabel("Language", { exact: true }).selectOption("es");
await page.waitForFunction(() => localStorage.getItem("silverchat_language") === "es");
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Seguridad", exact: true })
  .click();
await page.getByRole("heading", { name: "Seguridad", exact: true }).waitFor();
await page.setViewportSize({ width: 375, height: 812 });
await assertSummaryLayout("375px Spanish");
await page.screenshot({ path: "/tmp/opencode/task016-security-375-es.png", fullPage: true });
await page.setViewportSize({ width: 1280, height: 900 });
await page.getByRole("button", { name: "Activar 2FA", exact: true }).click();
const localizedDialog = page.getByRole("dialog");
await localizedDialog.getByText(/Escanea este código/).waitFor();
assert.ok(
  (await localizedDialog.getByRole("button", { name: "Cancelar", exact: true }).count()) > 0,
);
assert.ok(
  (await localizedDialog
    .getByRole("button", { name: "Verificar y continuar", exact: true })
    .count()) > 0,
);
await page.keyboard.press("Escape");
await localizedDialog.waitFor({ state: "detached" });
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Apariencia", exact: true })
  .click();
await page.getByLabel("Idioma", { exact: true }).selectOption("en");
await page.waitForFunction(() => localStorage.getItem("silverchat_language") === "en");
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Security", exact: true })
  .click();
await page.getByRole("heading", { name: "Security", exact: true }).waitFor();
console.log("PASS security screen and 2FA dialog use the active locale immediately");

user.factors = [{ id: "factor-a", factor_type: "totp", status: "verified" }];
backupRowCount = 1;
deviceRowCount = 1;
// Let the debounced language save settle before the reload hydrates from mock settings.
await page.waitForTimeout(800);
await page.reload();
await summary.getByText("Saved", { exact: true }).waitFor();
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
const disabledDialog = page.getByRole("dialog", { name: "Two-factor authentication disabled" });
await disabledDialog.waitFor();
const ring = disabledDialog.locator("progress.security-success-ring");
assert.equal(await ring.count(), 1);
assert.equal(await disabledDialog.locator("h2").count(), 0, "no duplicate visible heading");
assert.equal(
  await disabledDialog.getByText("Two-factor authentication disabled", { exact: true }).count(),
  1,
  "exactly one visible success message",
);
assert.equal(await disabledDialog.getByText("3", { exact: true }).count(), 0);
assert.equal(
  await ring.evaluate((element) => getComputedStyle(element).appearance),
  "none",
  "native progress appearance must be removed",
);
assert.ok(
  await ring.evaluate((element) =>
    getComputedStyle(element).backgroundImage.includes("conic-gradient"),
  ),
);
const hiddenProgressRules = await page.evaluate(() => {
  let count = 0;
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules?.length) walk(rule.cssRules);
      if (rule.selectorText?.includes("security-success-ring::")) count += 1;
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules);
    } catch {
      // Cross-origin sheets are irrelevant to the bundled styles.
    }
  }
  return count;
});
assert.ok(
  hiddenProgressRules >= 2,
  `engine-specific native progress hiding rules must survive (found ${hiddenProgressRules})`,
);
const check = disabledDialog.locator(".security-success-check");
assert.equal(await check.evaluate((element) => getComputedStyle(element).transform), "none");
const order = await disabledDialog.evaluate((dialog) => {
  const checkBox = dialog.querySelector(".security-success-check").getBoundingClientRect();
  const messageBox = dialog.querySelector(".security-success-body > p").getBoundingClientRect();
  const doneBox = dialog.querySelector(".security-dialog-actions button").getBoundingClientRect();
  return {
    afterCheck: messageBox.top >= checkBox.bottom - 1,
    beforeDone: messageBox.bottom <= doneBox.top + 1,
  };
});
assert.ok(order.afterCheck, "message sits below the check");
assert.ok(order.beforeDone, "message sits above Done");
const dialogBox = await disabledDialog.boundingBox();
await page.screenshot({ path: "/tmp/opencode/task016-ring-start.png", clip: dialogBox });
await page.waitForTimeout(1300);
await page.screenshot({ path: "/tmp/opencode/task016-ring-mid.png", clip: dialogBox });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/opencode/task016-ring-end.png", clip: dialogBox });
await disabledDialog.waitFor({ state: "detached", timeout: 5000 });
console.log("PASS one success message between a static check and Done; only the ring depletes");

const enable2fa = async () => {
  await page.getByRole("button", { name: "Enable 2FA", exact: true }).click();
  await verify();
  const codesDialog = page.getByRole("dialog", { name: "Save your backup codes", exact: true });
  await codesDialog.getByLabel("I’ve saved these codes").check();
  await codesDialog.getByRole("button", { name: "Done", exact: true }).click();
  await codesDialog.waitFor({ state: "detached" });
};
await enable2fa();
failDisable = true;
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
await page.getByText("We couldn’t complete that change. Check your code and try again.").waitFor();
assert.equal(
  await page.getByRole("dialog", { name: "Two-factor authentication disabled" }).count(),
  0,
);
await page.keyboard.press("Escape");
await page.getByRole("dialog").waitFor({ state: "detached" });
failDisable = false;
console.log("PASS failed 2FA disable shows no success confirmation");

await page.setViewportSize({ width: 375, height: 812 });
await visit("/settings/account", "Account");
const danger = page.locator(".danger-zone");
assert.equal(await danger.getByRole("heading", { name: "Danger Zone", exact: true }).count(), 1);
const deleteButton = danger.getByRole("button", { name: "Delete Account", exact: true });
assert.equal(await deleteButton.count(), 1);
assert.equal(await deleteButton.locator("svg").count(), 1);
await deleteButton.click();
const deleteDialog = page.getByRole("dialog", { name: "Delete your account?" });
await deleteDialog.waitFor();
const deleteFooter = await deleteDialog.locator(".security-dialog-actions").evaluate((footer) => {
  const buttons = [...footer.querySelectorAll("button")];
  return {
    count: buttons.length,
    left: buttons[0]?.getBoundingClientRect().left ?? 0,
    right: buttons[1]?.getBoundingClientRect().left ?? 0,
    inside: buttons.every(
      (button) => button.getBoundingClientRect().right <= footer.getBoundingClientRect().right + 1,
    ),
  };
});
assert.equal(deleteFooter.count, 2);
assert.ok(deleteFooter.left < deleteFooter.right);
assert.ok(deleteFooter.inside);
await page.keyboard.press("Escape");
await deleteDialog.waitFor({ state: "detached" });
console.log("PASS danger zone heading and deletion dialog footer stay ordered and contained");

await page.setViewportSize({ width: 1280, height: 900 });
await visit("/settings/security", "Security");
await page.locator(".security-summary-row").first().click();
assert.ok(page.url().includes("#two-factor"), "pointer activation of 2FA row reaches management");
await visit("/settings/security", "Security");
await page.locator(".security-summary-row").nth(1).focus();
await page.keyboard.press("Enter");
assert.ok(
  page.url().includes("#two-factor"),
  "keyboard activation of backup row reaches management",
);
await visit("/settings/security", "Security");
const devicesRow = page.locator(".security-summary-row").nth(3);
const deviceBadge = devicesRow.locator('.security-summary-status[data-count="true"]');
assert.equal(await deviceBadge.textContent(), "1");
assert.equal(
  await devicesRow.getByText("1", { exact: true }).count(),
  1,
  "device count is rendered once, in the badge",
);
assert.equal(
  await devicesRow.locator(".security-summary-value").count(),
  0,
  "device count must not repeat below the label",
);
const manage = devicesRow.locator(".security-summary-manage");
assert.equal(await manage.textContent(), "Manage");
const manageStyle = await manage.evaluate((element) => {
  const style = getComputedStyle(element);
  const label = element
    .closest(".security-summary-text")
    .querySelector(".security-summary-label")
    .getBoundingClientRect();
  return {
    weight: Number(style.fontWeight),
    sameColor: style.color === getComputedStyle(element.closest(".security-summary-text")).color,
    below: element.getBoundingClientRect().top >= label.bottom - 1,
  };
});
assert.ok(manageStyle.weight >= 700, "Manage must be bold");
assert.ok(manageStyle.sameColor, "Manage must use normal foreground color");
assert.ok(manageStyle.below, "Manage must sit below the Active devices label");
assert.equal(
  await devicesRow.locator(".security-summary-trailing svg").count(),
  1,
  "chevron stays at the trailing edge",
);
console.log(
  "PASS all rows activate by pointer and keyboard; count sits once in the badge with Manage below",
);

// Regenerating backup codes must not replay the initial-enrollment confirmation.
await page.getByRole("button", { name: "Regenerate backup codes", exact: true }).click();
await verify();
const regenerated = page.getByRole("dialog", { name: "Save your backup codes", exact: true });
await regenerated.getByLabel("I’ve saved these codes").check();
await regenerated.getByRole("button", { name: "Done", exact: true }).click();
await regenerated.waitFor({ state: "detached" });
assert.equal(
  await page.getByRole("dialog", { name: "2FA setup completed successfully" }).count(),
  0,
);
console.log("PASS backup regeneration does not show the enrollment success modal");

await page.locator(".settings-sidebar").getByRole("link", { name: "Appearance" }).click();
await page.getByLabel("Language", { exact: true }).selectOption("es");
await page.waitForFunction(() => localStorage.getItem("silverchat_language") === "es");
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Seguridad", exact: true })
  .click();
await page.getByRole("button", { name: "Desactivar 2FA", exact: true }).click();
const esDialog = page.getByRole("dialog");
await esDialog.getByText("Código de autenticación", { exact: true }).waitFor();
assert.equal(await esDialog.getByLabel("Dígito 1", { exact: true }).count(), 1);
await page.keyboard.press("Escape");
await esDialog.waitFor({ state: "detached" });
await page.getByRole("button", { name: "Regenerar códigos de respaldo", exact: true }).click();
await page.getByLabel("Dígito 1", { exact: true }).fill("123456");
await page.getByRole("button", { name: "Verificar y continuar", exact: true }).click();
const esCodes = page.getByRole("dialog", { name: "Guarda tus códigos de respaldo", exact: true });
await esCodes.getByRole("button", { name: "Descargar .txt", exact: true }).waitFor();
await esCodes.getByRole("button", { name: "Copiar todo", exact: true }).waitFor();
await esCodes.getByLabel("Ya guardé estos códigos").check();
await esCodes.getByRole("button", { name: "Listo", exact: true }).click();
await esCodes.waitFor({ state: "detached" });
assert.equal(
  await page.getByRole("dialog", { name: "Configuración de 2FA completada correctamente" }).count(),
  0,
);
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Apariencia", exact: true })
  .click();
await page.getByLabel("Idioma", { exact: true }).selectOption("en");
await page.waitForFunction(() => localStorage.getItem("silverchat_language") === "en");
await page
  .locator(".settings-sidebar")
  .getByRole("link", { name: "Security", exact: true })
  .click();
console.log("PASS reused code-input and backup-code labels translate in both locales");

// Review the themed summary and confirmation with a non-default dark accent.
await page.locator(".settings-sidebar").getByRole("link", { name: "Appearance" }).click();
await page.locator(".theme-option", { hasText: "Dark" }).click();
await page.locator('.accent-swatch[aria-label="purple"]').click();
await page.waitForTimeout(800);
await page.setViewportSize({ width: 375, height: 812 });
await visit("/settings/security", "Security");
await page.locator(".security-summary-row").nth(3).waitFor();
await assertSummaryLayout("375px dark purple");
await page.screenshot({
  path: "/tmp/opencode/task016-security-375-dark-purple.png",
  fullPage: true,
});
assert.ok(
  await page.locator(".security-summary-manage").evaluate((element) => {
    const text = element.closest(".security-summary-text");
    return getComputedStyle(element).color === getComputedStyle(text).color;
  }),
  "Manage keeps normal foreground text in dark themes",
);
await page.setViewportSize({ width: 1280, height: 900 });
await visit("/settings/security", "Security");
console.log("PASS summary keeps normal foreground Manage text in dark purple theme");

// Disable, then complete a fresh enrollment: only the Done step shows the shared success modal.
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
const darkDisabled = page.getByRole("dialog", { name: "Two-factor authentication disabled" });
await darkDisabled.waitFor();
const darkRingBox = await darkDisabled.boundingBox();
await page.screenshot({ path: "/tmp/opencode/task016-ring-dark-purple.png", clip: darkRingBox });
await darkDisabled.waitFor({ state: "detached", timeout: 5000 });
await page.getByRole("button", { name: "Enable 2FA", exact: true }).click();
await verify();
const enrollmentCodes = page.getByRole("dialog", { name: "Save your backup codes", exact: true });
await enrollmentCodes.getByLabel("I’ve saved these codes").check();
await enrollmentCodes.getByRole("button", { name: "Done", exact: true }).click();
const enrollmentSuccess = page.getByRole("dialog", { name: "2FA setup completed successfully" });
await enrollmentSuccess.waitFor();
assert.equal(await enrollmentSuccess.locator("progress.security-success-ring").count(), 1);
assert.equal(await enrollmentSuccess.locator("h2").count(), 0);
assert.equal(
  await enrollmentSuccess.getByText("2FA setup completed successfully", { exact: true }).count(),
  1,
);
await enrollmentSuccess.waitFor({ state: "detached", timeout: 5000 });
console.log("PASS shared success modal appears once after initial enrollment and auto-dismisses");

// Reduced motion keeps a static ring, and the optional Done action closes immediately.
await page.emulateMedia({ reducedMotion: "reduce" });
await page.getByRole("button", { name: "Disable 2FA", exact: true }).click();
await verify();
const reducedDialog = page.getByRole("dialog", { name: "Two-factor authentication disabled" });
await reducedDialog.waitFor();
assert.equal(
  await reducedDialog.locator("progress.security-success-ring").getAttribute("value"),
  "100",
  "reduced motion must not animate the ring",
);
await reducedDialog.getByRole("button", { name: "Done", exact: true }).click();
await reducedDialog.waitFor({ state: "detached" });
await page.emulateMedia({ reducedMotion: "no-preference" });
console.log("PASS reduced-motion ring stays static and Done closes the confirmation");

assert.deepEqual(errors, []);
await browser.close();
