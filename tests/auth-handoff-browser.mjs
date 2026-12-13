// Run against Vite with mocked auth/data boundaries. No remote users or emails.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const origin = process.env.UI_BASE_URL ?? "http://127.0.0.1:5175";
const id = "11111111-1111-4111-8111-111111111111";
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
  aal: "aal1",
  mfaRequired: false,
  mfaChallengeId: null,
  factorId: null,
});

let signedIn = false;
const failures = [];

async function installMocks(context) {
  await context.route("**/api/auth/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/refresh")) {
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
        body: JSON.stringify(user),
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
  const note = page.getByText("SilverChat will pick up your session here.");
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
  await waiting.goto(`${origin}/auth/check-email?email=alice%40example.test&redirect=%2Fchats`);
  await waiting.getByRole("heading", { name: "Check your email" }).waitFor();

  signedIn = true;
  const completing = await context.newPage();
  completing.setDefaultTimeout(10000);
  completing.on("pageerror", (error) => failures.push(error.message));
  await completing.goto(`${origin}/auth/post-login?at=temporary-access-token&redirect=%2Fchats`);

  await waiting.waitForURL(/\/chats$/);
  assert.equal(completing.url().includes("temporary-access-token"), false);

  assert.deepEqual(failures, []);
  console.log("PASS check-email focus revalidation");
  console.log("PASS cross-tab magic link handoff");
} finally {
  await browser.close();
}
