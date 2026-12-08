// Verifies the recovery path when the Turnstile script itself cannot load.
// Run against Vite with VITE_TURNSTILE_SITE_KEY set and Cloudflare blocked.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const origin = process.env.UI_BASE_URL ?? "http://127.0.0.1:5176";
const context = await browser.newContext({
  locale: "en-US",
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
await page.route("**/api/auth/**", (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path.endsWith("/refresh"))
    return route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: "no_session" }),
    });
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.goto(`${origin}/auth/login`);
await page.getByRole("heading", { name: "Welcome back" }).waitFor();
await page.getByText("We couldn’t verify your browser. Reload the page and try again.").waitFor();
assert.equal(await page.getByRole("button", { name: "Send magic link" }).isDisabled(), true);
console.log("PASS login shows a recovery message when the Turnstile script cannot load");

await browser.close();
