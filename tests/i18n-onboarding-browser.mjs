// Onboarding and chat-home language resolution plus floating-banner gating.
// Mocked auth/data boundaries only; no real account or remote service is touched.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
// A Spanish device must stay Spanish through onboarding even when the account
// still holds the default English language.
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  locale: "es-ES",
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

const userId = "55555555-5555-4555-8555-555555555555";
const user = {
  id: userId,
  email: "onboarding@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};
const makeJwt = () =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
    JSON.stringify({ sub: userId, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url")}.signature`;

const settings = {
  user_id: userId,
  theme: "system",
  accent: "blue",
  language: "en",
  language_explicit: false,
  notifications_enabled: true,
  read_receipts_enabled: true,
};
const patches = [];

const fulfill = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

await page.route("**/api/auth/**", async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path.endsWith("/refresh")) {
    return fulfill(route, {
      accessToken: makeJwt(),
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user,
      aal: "aal2",
      mfaRequired: false,
      factorId: null,
      mfaChallengeId: null,
    });
  }
  return fulfill(route, { ok: true });
});

await page.route("https://supabase.test/**", async (route) => {
  const request = route.request();
  const path = new URL(request.url()).pathname;
  if (path.endsWith("/user")) return fulfill(route, user);
  if (path.endsWith("/profiles"))
    return fulfill(route, {
      id: userId,
      username: "alice",
      display_name: "Alice Rivera",
      first_name: "Alice",
      last_name: "Rivera",
      bio: "",
      avatar_url: null,
      social_links: {},
      scheduled_deletion_at: null,
      username_changed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      last_seen_at: null,
    });
  if (path.endsWith("/user_settings")) {
    if (request.method() === "PATCH") {
      const body = request.postDataJSON();
      patches.push(body);
      Object.assign(settings, body);
    }
    return fulfill(route, settings);
  }
  return fulfill(route, []);
});

const origin = process.env.UI_BASE_URL ?? "http://127.0.0.1:5175";
const notificationCopy = "Activa las notificaciones para recibir mensajes";
const updateCopy = "Nueva versión disponible.";

// --- Onboarding: Spanish device, English default account ------------------------
await page.goto(`${origin}/onboarding/welcome`);
await page.getByRole("heading", { name: /Bienvenido a SilverChat/ }).waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
assert.equal(await page.locator("#language").inputValue(), "es");
await page.waitForTimeout(500);
assert.equal(await page.getByText(notificationCopy).count(), 0);
assert.equal(await page.getByText(updateCopy).count(), 0);
console.log("PASS onboarding stays Spanish and hides floating banners");

// --- Finish onboarding: the choice becomes explicit -----------------------------
await page.getByRole("button", { name: "Empezar" }).click();
await page.getByText("Selecciona un chat").waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
const languagePatch = patches.find((patch) => patch.language === "es");
assert.ok(languagePatch, "finishing onboarding must persist the Spanish choice");
assert.equal(languagePatch.language_explicit, true);
await page.waitForTimeout(500);
assert.equal(await page.getByText(notificationCopy).count(), 0);
assert.equal(await page.getByText(updateCopy).count(), 0);
console.log("PASS finishing onboarding saves an explicit language and hides banners on chats");

// --- Skip onboarding: no language choice is persisted ----------------------------
patches.length = 0;
await page.goto(`${origin}/onboarding/welcome`);
await page.getByRole("button", { name: "Saltar por ahora" }).click();
await page.getByText("Selecciona un chat").waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
assert.equal(patches.length, 0, "skipping onboarding must not save a language choice");
console.log("PASS skipping onboarding keeps the device language without saving it");

// --- A non-explicit account language yields to the device -----------------------
settings.language = "en";
settings.language_explicit = false;
await page.goto(`${origin}/chats`);
await page.getByText("Selecciona un chat").waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "es");
console.log("PASS a non-explicit account language yields to the Spanish device");

// --- An explicit account language overrides the device --------------------------
settings.language = "en";
settings.language_explicit = true;
await page.goto(`${origin}/chats`);
await page.getByText("Select a chat").waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
console.log("PASS an explicit account language overrides the device");

assert.deepEqual(errors, []);
await browser.close();
