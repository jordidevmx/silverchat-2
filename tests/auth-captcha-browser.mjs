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

const errorCopy = "We couldn’t verify your browser. Reload the page and try again.";
const pages = [
  ["/auth/login", "Welcome back", "Send magic link"],
  ["/auth/signup", "Create your account", "Create account"],
  ["/auth/check-email?email=person%40example.test", "Check your email", /Resend/],
];

for (const width of [320, 344, 375, 412, 768, 1280]) {
  await page.setViewportSize({ width, height: 900 });
  for (const [path, heading, buttonName] of pages) {
    await page.goto(`${origin}${path}`);
    await page.getByRole("heading", { name: heading }).waitFor();
    await page.getByText(errorCopy).waitFor();
    assert.equal(await page.getByRole("button", { name: buttonName }).isDisabled(), true);
    const layout = await page.evaluate(() => ({
      docWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      innerWidth,
    }));
    assert.ok(
      layout.docWidth <= layout.innerWidth && layout.bodyWidth <= layout.innerWidth,
      `${path} at ${width}px overflows: ${JSON.stringify(layout)}`,
    );
    const field = await page.locator(".turnstile-field").boundingBox();
    assert.ok(
      field && field.x >= 0 && field.x + field.width <= width + 1,
      `${path} at ${width}px clips the Turnstile field: ${JSON.stringify(field)}`,
    );
  }
}

await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${origin}/auth/login`);
await page.getByText(errorCopy).waitFor();
await Promise.all([
  page.waitForEvent("framenavigated"),
  page.getByRole("button", { name: "Reload page", exact: true }).click(),
]);
await page.getByText(errorCopy).waitFor();
console.log("PASS login, signup and check-email show a contained Turnstile recovery at 320-1280px");

await browser.close();
