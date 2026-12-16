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

const widgetContext = await browser.newContext({
  locale: "en-US",
  viewport: { width: 320, height: 812 },
});
const widgetPage = await widgetContext.newPage();
widgetPage.setDefaultTimeout(15000);
await widgetPage.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/javascript",
    body: `
      window.turnstile = {
        render(container, params) {
          window.__turnstileParams = params;
          const frame = document.createElement("div");
          frame.style.width = "300px";
          frame.style.height = "0px";
          container.appendChild(frame);
          window.__setTurnstileHeight = (height) => { frame.style.height = height + "px"; };
          return "widget-1";
        },
        remove() {},
        reset() {},
        getResponse() { return ""; },
      };
      window.onloadTurnstileCallback?.();
    `,
  }),
);
await widgetPage.route("**/api/auth/**", (route) =>
  route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ error: "no_session" }),
  }),
);
await widgetPage.goto(`${origin}/auth/login`);
await widgetPage.waitForFunction(() => Boolean(window.__turnstileParams));
const params = await widgetPage.evaluate(() => window.__turnstileParams);
assert.equal(params.appearance, "interaction-only");
assert.equal(params["feedback-enabled"], false);
const heightFor = (widgetHeight) =>
  widgetPage.evaluate((h) => {
    window.__setTurnstileHeight(h);
    return new Promise((resolve) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          resolve(
            document.querySelector(".turnstile-viewport")?.getBoundingClientRect().height ?? -1,
          ),
        ),
      ),
    );
  }, widgetHeight);
assert.ok((await heightFor(0)) <= 1, "hidden interaction-only widget takes no space");
const expanded = await heightFor(65);
const fieldWidth = await widgetPage
  .locator(".turnstile-field")
  .evaluate((element) => element.clientWidth);
assert.ok(
  Math.abs(expanded - 65 * Math.min(1, fieldWidth / 300)) < 1,
  `measured widget height should scale: ${expanded} vs ${fieldWidth}`,
);
console.log("PASS Turnstile hides until interaction and follows the rendered height");

// A loaded Turnstile script whose challenge never resolves must not leave the
// form silently disabled forever: the contained fallback must appear on its own.
const hangContext = await browser.newContext({
  locale: "en-US",
  viewport: { width: 375, height: 812 },
});
const hangPage = await hangContext.newPage();
hangPage.setDefaultTimeout(25000);
await hangPage.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/javascript",
    body: `
      window.turnstile = {
        render(container) {
          const frame = document.createElement("div");
          frame.style.width = "300px";
          frame.style.height = "65px";
          container.appendChild(frame);
          return "widget-hanging";
        },
        remove() {},
        reset() {},
        getResponse() { return ""; },
      };
      window.onloadTurnstileCallback?.();
    `,
  }),
);
await hangPage.route("**/api/auth/**", (route) =>
  route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ error: "no_session" }),
  }),
);
await hangPage.goto(`${origin}/auth/login`);
await hangPage.locator(".turnstile-fallback").waitFor({ state: "visible", timeout: 22000 });
assert.equal(await hangPage.getByRole("button", { name: "Send magic link" }).isDisabled(), true);
const hangLayout = await hangPage.evaluate(() => ({
  docWidth: document.documentElement.scrollWidth,
  bodyWidth: document.body.scrollWidth,
  innerWidth,
}));
assert.ok(
  hangLayout.docWidth <= hangLayout.innerWidth && hangLayout.bodyWidth <= hangLayout.innerWidth,
  `hanging Turnstile overflows at 375px: ${JSON.stringify(hangLayout)}`,
);
console.log("PASS a stalled Turnstile challenge surfaces the contained fallback");

// Once Cloudflare hands control to the user (interaction-only shows a
// checkbox), waiting for them is not a load failure.
const slowContext = await browser.newContext({
  locale: "en-US",
  viewport: { width: 375, height: 812 },
});
const slowPage = await slowContext.newPage();
slowPage.setDefaultTimeout(25000);
await slowPage.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) =>
  route.fulfill({
    status: 200,
    contentType: "text/javascript",
    body: `
      window.turnstile = {
        render(container, params) {
          window.__turnstileParams = params;
          return "widget-interactive";
        },
        remove() {},
        reset() {},
        getResponse() { return ""; },
      };
      window.onloadTurnstileCallback?.();
    `,
  }),
);
await slowPage.route("**/api/auth/**", (route) =>
  route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ error: "no_session" }),
  }),
);
await slowPage.goto(`${origin}/auth/login`);
await slowPage.waitForFunction(() => Boolean(window.__turnstileParams));
await slowPage.evaluate(() => window.__turnstileParams["before-interactive-callback"]?.());
await slowPage.waitForTimeout(16000);
assert.equal(
  await slowPage.locator(".turnstile-fallback").isVisible(),
  false,
  "an interactive challenge waiting for the user must not show the load-failure fallback",
);
console.log("PASS an interactive challenge waiting for the user is not timed out");

await browser.close();
