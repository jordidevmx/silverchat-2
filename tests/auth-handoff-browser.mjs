// Run against Vite with mocked auth/data boundaries. No remote users or emails.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const origin = process.env.UI_BASE_URL ?? "http://127.0.0.1:5175";
const id = "11111111-1111-4111-8111-111111111111";
const factorId = "22222222-2222-4222-8222-222222222222";
let mfaRequired = false;
const user = () => ({
  id,
  email: "alice@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: mfaRequired
    ? [
        {
          id: factorId,
          factor_type: "totp",
          status: "verified",
          friendly_name: "Authenticator app",
        },
      ]
    : [],
});
const profile = {
  id,
  username: "alice",
  display_name: "Alice",
  avatar_url: null,
  first_name: null,
  last_name: null,
  bio: null,
  social_links: {},
  last_seen_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};
const jwt = () =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
    JSON.stringify({ sub: id, aal: "aal1", exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url")}.signature`;
const session = () => ({
  accessToken: jwt(),
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id, email: "alice@example.test" },
  aal: mfaRequired ? "aal1" : "aal2",
  mfaRequired,
  mfaChallengeId: mfaRequired ? "33333333-3333-4333-8333-333333333333" : null,
  factorId: mfaRequired ? factorId : null,
});

let signedIn = false;
let refreshCalls = 0;
const failures = [];

async function installMocks(context) {
  await context.route("**/api/auth/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/refresh")) {
      refreshCalls += 1;
      if (!signedIn) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: "no_session" }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(session()),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  await context.route("https://supabase.test/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/user")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(user()),
      });
    }
    if (url.pathname.endsWith("/profiles")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(profile),
      });
    }
    if (url.pathname.endsWith("/user_settings")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ theme: "system", accent: "blue", language: "en" }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });
}

const browser = await launchBrowser();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await installMocks(context);

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => failures.push(error.message));

  await page.goto(`${origin}/auth/check-email?email=alice%40example.test&redirect=%2Fchats`);
  await page.getByRole("heading", { name: "Check your email" }).waitFor();
  const note = page.getByText("same browser on this device");
  await note.waitFor();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await note.isVisible(), true);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
  }
  const accents = ["blue", "purple", "red", "orange", "yellow", "green"];
  for (const theme of ["light", "dark"]) {
    for (const accent of accents) {
      await page.evaluate(
        ({ theme, accent, accents }) => {
          const root = document.documentElement;
          if (theme === "dark") root.setAttribute("data-theme", "dark");
          else root.removeAttribute("data-theme");
          for (const name of accents) root.classList.remove(`theme-${name}`);
          root.classList.add(`theme-${accent}`);
        },
        { theme, accent, accents },
      );
      assert.equal(await note.isVisible(), true);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  signedIn = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForURL(/\/chats$/);

  signedIn = false;
  const waiting = await context.newPage();
  waiting.setDefaultTimeout(10000);
  waiting.on("pageerror", (error) => failures.push(error.message));
  // The installed PWA is normally backgrounded while the link opens in another
  // window. Force the hidden state so this scenario exercises the broadcast
  // path rather than the visible focus fallback.
  await waiting.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
  });
  await waiting.goto(`${origin}/auth/check-email?email=alice%40example.test&redirect=%2Fchats`);
  await waiting.getByRole("heading", { name: "Check your email" }).waitFor();
  assert.equal(await waiting.evaluate(() => document.visibilityState), "hidden");

  signedIn = true;
  const completing = await context.newPage();
  completing.setDefaultTimeout(10000);
  completing.on("pageerror", (error) => failures.push(error.message));
  await completing.goto(`${origin}/auth/post-login?at=temporary-access-token&redirect=%2Fchats`);

  await waiting.waitForURL(/\/chats$/);
  assert.equal(completing.url().includes("temporary-access-token"), false);
  const refreshesAfterHandoff = refreshCalls;
  await waiting.evaluate(() => window.dispatchEvent(new Event("focus")));
  await waiting.waitForTimeout(150);
  assert.equal(refreshCalls, refreshesAfterHandoff);

  mfaRequired = true;
  signedIn = false;
  const mfaFocus = await context.newPage();
  mfaFocus.setDefaultTimeout(10000);
  mfaFocus.on("pageerror", (error) => failures.push(error.message));
  await mfaFocus.goto(`${origin}/auth/check-email?email=alice%40example.test&redirect=%2Fchats`);
  await mfaFocus.getByRole("heading", { name: "Check your email" }).waitFor();
  signedIn = true;
  await mfaFocus.evaluate(() => window.dispatchEvent(new Event("focus")));
  await mfaFocus.waitForURL(/\/auth\/2fa-verify/);
  await mfaFocus.getByRole("heading", { name: "Two-factor authentication" }).waitFor();
  mfaRequired = false;
  await mfaFocus.waitForTimeout(2_100);
  await mfaFocus.evaluate(() => window.dispatchEvent(new Event("focus")));
  await mfaFocus.waitForURL(/\/chats$/);

  mfaRequired = true;
  signedIn = true;
  const mfaWaiting = await context.newPage();
  mfaWaiting.setDefaultTimeout(10000);
  mfaWaiting.on("pageerror", (error) => failures.push(error.message));
  await mfaWaiting.goto(`${origin}/auth/check-email?email=alice%40example.test&redirect=%2Fchats`);
  await mfaWaiting.waitForURL(/\/auth\/2fa-verify/);
  const mfaCompleting = await context.newPage();
  mfaCompleting.setDefaultTimeout(10000);
  mfaCompleting.on("pageerror", (error) => failures.push(error.message));
  await mfaCompleting.goto(`${origin}/auth/post-login?at=temporary-access-token&redirect=%2Fchats`);
  await mfaCompleting.getByRole("heading", { name: "Two-factor authentication" }).waitFor();
  await mfaCompleting.waitForTimeout(2_100);
  mfaRequired = false;
  await mfaCompleting.evaluate(() => window.dispatchEvent(new Event("focus")));
  await mfaWaiting.waitForURL(/\/chats$/);

  assert.deepEqual(failures, []);
  console.log("PASS check-email focus revalidation");
  console.log("PASS cross-tab magic link handoff");
  console.log("PASS mfa completion focus handoff");
  console.log("PASS mfa completion cross-tab handoff");
} finally {
  await browser.close();
}
