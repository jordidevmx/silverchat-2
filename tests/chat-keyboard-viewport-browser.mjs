// Regression: the mobile conversation frame must follow the visual viewport when
// the virtual keyboard opens, keeping header, messages, composer and navigation visible.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const uid = (n) => `${String(n).padStart(8, "0")}-4444-4444-8444-444444444444`;
const me = uid(1);
const other = uid(2);
const chatId = uid(200);
const messageId = uid(6001);
const nowIso = () => new Date().toISOString();
const baseUrl = process.env.TEST_BASE_URL ?? process.env.UI_BASE_URL ?? "http://127.0.0.1:5173";

const user = {
  id: me,
  email: "alice@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};
const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;
const profiles = [
  {
    id: me,
    username: "alice",
    display_name: "Alice Rivera",
    avatar_url: null,
    scheduled_deletion_at: null,
  },
  {
    id: other,
    username: "sofia",
    display_name: "Sofia Creator",
    avatar_url: null,
    last_seen_at: nowIso(),
  },
];
const chat = {
  id: chatId,
  type: "group",
  name: "Design squad",
  direct_pair_key: null,
  status: "active",
  avatar_url: null,
  community_id: null,
  created_at: nowIso(),
};
const members = [
  {
    chat_id: chatId,
    user_id: me,
    role: "admin",
    joined_at: "2020-01-01T00:00:00Z",
    manually_unread: false,
  },
  {
    chat_id: chatId,
    user_id: other,
    role: "member",
    joined_at: "2020-01-01T00:00:00Z",
    manually_unread: false,
  },
];
const message = {
  id: messageId,
  chat_id: chatId,
  channel_id: null,
  sender_id: other,
  type: "text",
  content: "Hey there today!",
  created_at: nowIso(),
  deleted_at: null,
  deleted_for_everyone: false,
  edited_at: null,
  is_pinned_in_chat: false,
  reply_to_message_id: null,
  reply_to_story_id: null,
  file_upload_id: null,
  media_thumbnail_upload_id: null,
  mentions: null,
  media_peaks: null,
  forwarded_from_message_id: null,
  location_data: null,
  contact_data: null,
};

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const respond = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

await context.route("**/api/auth/**", (r) =>
  respond(r, {
    accessToken: jwt,
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    user,
    aal: "aal2",
    mfaRequired: false,
  }),
);
await context.route("https://supabase.test/**", async (route) => {
  const req = route.request();
  const url = new URL(req.url());
  const s = url.searchParams;
  const p = url.pathname;
  const object = req.headers().accept?.includes("object");
  const result = (arr) => respond(route, object ? (arr[0] ?? null) : arr);
  const filter = (arr) =>
    arr.filter((row) =>
      [...s].every(([k, v]) => !v.startsWith("eq.") || String(row[k]) === v.slice(3)),
    );

  if (p.endsWith("/user")) return respond(route, user);
  if (p.endsWith("/profiles")) return respond(route, profiles[0]);
  if (p.endsWith("/user_settings"))
    return respond(route, {
      user_id: me,
      theme: "dark",
      accent: "blue",
      language: "en",
      read_receipts_enabled: true,
    });
  if (p.endsWith("/profiles_visible") || p.endsWith("/rpc/read_profiles_visible"))
    return result(filter(profiles));
  if (p.endsWith("/user_blocks") || p.endsWith("/profiles_blocked")) return result([]);
  if (p.endsWith("/app_config")) return result([{ key: "avatar_gradient_palette", value: [] }]);
  if (p.endsWith("/chats")) return result(filter([chat]));
  if (p.endsWith("/chat_members")) return result(filter(members));
  if (p.endsWith("/chat_requests")) return result([]);
  if (p.endsWith("/message_receipts") || p.endsWith("/message_reactions"))
    return result(filter([]));
  if (p.endsWith("/messages")) {
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      sentMessages.push(body);
      return result([{ ...message, ...body, id: body.id ?? uid(9001), created_at: nowIso() }]);
    }
    return result(filter([]));
  }
  if (p.includes("/rpc/")) {
    const fn = p.split("/").at(-1);
    if (fn === "get_chat_messages") return respond(route, [message]);
    return respond(route, null);
  }
  return respond(route, []);
});

const page = await context.newPage();
const errors = [];
const sentMessages = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  const viewport = new EventTarget();
  const state = { height: undefined, offsetTop: 0 };
  Object.defineProperties(viewport, {
    height: { get: () => state.height ?? window.innerHeight },
    width: { get: () => window.innerWidth },
    offsetTop: { get: () => state.offsetTop },
    offsetLeft: { get: () => 0 },
    pageTop: { get: () => state.offsetTop },
    pageLeft: { get: () => 0 },
    scale: { get: () => 1 },
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    get: () => viewport,
  });
  Object.defineProperty(window, "__setVisualViewport", {
    configurable: true,
    value: ({ height, offsetTop }) => {
      state.height = height;
      if (offsetTop !== undefined) state.offsetTop = offsetTop;
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    },
  });
});

try {
  await page.goto(`${baseUrl}/chats/${chatId}`);
  await page.locator('[data-slot="conversation-shell-header"]').waitFor();
  await page.locator(".message-row").waitFor();
  await page.locator(".conversation-composer").waitFor();
  await page.locator(".app-navigation").waitFor();
  // The account preference arrives after hydration; the theme-aware manifest,
  // color-scheme meta and canvas must follow it without exposing a light surface.
  await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
  await page.waitForFunction(
    () =>
      document.querySelector('link[rel="manifest"]')?.getAttribute("href") ===
      "/manifest-dark.json",
  );
  const themedCanvas = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--background)";
    document.body.append(probe);
    const expected = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return {
      expected,
      html: getComputedStyle(document.documentElement).backgroundColor,
      body: getComputedStyle(document.body).backgroundColor,
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      metaColorScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute("content"),
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href"),
    };
  });
  assert.equal(
    themedCanvas.html,
    themedCanvas.expected,
    "the root canvas paints the dark background token",
  );
  assert.equal(themedCanvas.body, themedCanvas.expected);
  assert.equal(themedCanvas.colorScheme, "dark");
  assert.equal(themedCanvas.metaColorScheme, "dark");
  assert.equal(themedCanvas.manifest, "/manifest-dark.json");
  assert.notEqual(
    themedCanvas.expected,
    "rgb(239, 242, 246)",
    "the dark canvas must not expose the light launch surface",
  );
  await page.locator(".composer-input textarea").click();
  assert.equal(
    await page.evaluate(() => document.activeElement?.matches(".composer-input textarea")),
    true,
  );

  // The keyboard animates through intermediate visualViewport heights; the frame
  // must follow each step while the exposed canvas stays on the dark surface.
  for (const step of [
    { visualHeight: 800, offsetTop: 0, keyboardOpen: false },
    { visualHeight: 700, offsetTop: 0, keyboardOpen: true },
    { visualHeight: 600, offsetTop: 0, keyboardOpen: true },
    { visualHeight: 500, offsetTop: 0, keyboardOpen: true },
    { visualHeight: 380, offsetTop: 0, keyboardOpen: true },
  ]) {
    await page.evaluate((next) => window.__setVisualViewport(next), {
      height: step.visualHeight,
      offsetTop: step.offsetTop,
    });
    await page.waitForFunction(
      ([height, offsetTop]) =>
        document.documentElement.style.getPropertyValue("--app-viewport-height") ===
          `${height}px` &&
        document.documentElement.style.getPropertyValue("--app-viewport-top") === `${offsetTop}px`,
      [step.visualHeight, step.offsetTop],
    );
    const frame = await page.evaluate(() => {
      const shell = document.querySelector(".app-shell").getBoundingClientRect();
      const composer = document.querySelector(".conversation-composer").getBoundingClientRect();
      return {
        shellHeight: shell.height,
        composerBottom: composer.bottom,
        navDisplay: getComputedStyle(document.querySelector(".app-navigation")).display,
        keyboardState: document.documentElement.getAttribute("data-virtual-keyboard"),
        htmlBackground: getComputedStyle(document.documentElement).backgroundColor,
        bodyBackground: getComputedStyle(document.body).backgroundColor,
      };
    });
    assert.ok(
      Math.abs(frame.shellHeight - step.visualHeight) <= 1,
      `the frame tracks the intermediate visual viewport height (${step.visualHeight}px, got ${frame.shellHeight})`,
    );
    assert.equal(frame.htmlBackground, themedCanvas.expected);
    assert.equal(frame.bodyBackground, themedCanvas.expected);
    assert.equal(frame.keyboardState, step.keyboardOpen ? "open" : null);
    if (step.keyboardOpen) {
      assert.equal(frame.navDisplay, "none");
      assert.ok(
        Math.abs(frame.composerBottom - step.visualHeight) <= 2,
        `the composer reaches the intermediate keyboard edge (${frame.composerBottom})`,
      );
    } else {
      assert.notEqual(frame.navDisplay, "none");
    }
  }

  for (const keyboard of [
    { width: 390, height: 844, visualHeight: 380, offsetTop: 0 },
    { width: 390, height: 844, visualHeight: 380, offsetTop: 320 },
    { width: 900, height: 700, visualHeight: 380, offsetTop: 0 },
    { width: 900, height: 700, visualHeight: 380, offsetTop: 320 },
  ]) {
    await page.setViewportSize({ width: keyboard.width, height: keyboard.height });
    await page.evaluate((next) => window.__setVisualViewport(next), {
      height: keyboard.visualHeight,
      offsetTop: keyboard.offsetTop,
    });
    await page.waitForFunction(
      ([height, offsetTop]) =>
        document.documentElement.style.getPropertyValue("--app-viewport-height") ===
          `${height}px` &&
        document.documentElement.style.getPropertyValue("--app-viewport-top") === `${offsetTop}px`,
      [keyboard.visualHeight, keyboard.offsetTop],
    );
    const layout = await page.evaluate(() => {
      const rect = (selector) => {
        const el = document.querySelector(selector);
        if (!el) throw new Error(`Missing ${selector}`);
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      };
      return {
        header: rect('[data-slot="conversation-shell-header"]'),
        message: rect(".message-row"),
        composer: rect(".conversation-composer"),
        navDisplay: getComputedStyle(document.querySelector(".app-navigation")).display,
        keyboardState: document.documentElement.getAttribute("data-virtual-keyboard"),
      };
    });
    assert.equal(layout.keyboardState, "open");
    assert.equal(layout.navDisplay, "none");
    for (const name of ["header", "message", "composer"]) {
      const box = layout[name];
      assert.ok(
        box.top >= keyboard.offsetTop - 1 &&
          box.bottom <= keyboard.offsetTop + keyboard.visualHeight + 1,
        `${name} stays inside the visual viewport when the keyboard is open (${JSON.stringify(box)})`,
      );
    }
    assert.ok(layout.message.top >= layout.header.bottom - 1);
    assert.ok(layout.composer.top >= layout.message.bottom - 1);
    assert.ok(
      Math.abs(layout.composer.bottom - (keyboard.offsetTop + keyboard.visualHeight)) <= 2,
      `composer reaches the bottom of the visual viewport when the navigation is hidden (${layout.composer.bottom})`,
    );
  }

  for (const size of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() =>
      window.__setVisualViewport({ height: window.innerHeight, offsetTop: 0 }),
    );
    await page.waitForFunction(
      () =>
        Math.abs(
          Number.parseFloat(
            document.documentElement.style.getPropertyValue("--app-viewport-height"),
          ) - window.innerHeight,
        ) <= 1,
    );
    const layout = await page.evaluate(() => {
      const rect = (selector) => {
        const el = document.querySelector(selector);
        if (!el) throw new Error(`Missing ${selector}`);
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      };
      return {
        boxes: {
          header: rect('[data-slot="conversation-shell-header"]'),
          message: rect(".message-row"),
          composer: rect(".conversation-composer"),
          nav: rect(".app-navigation"),
        },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        scrollWidth: document.documentElement.scrollWidth,
        shellPosition: getComputedStyle(document.querySelector(".app-shell")).position,
        htmlOverflow: getComputedStyle(document.documentElement).overflow,
        bodyOverflow: getComputedStyle(document.body).overflow,
        navDisplay: getComputedStyle(document.querySelector(".app-navigation")).display,
        keyboardState: document.documentElement.getAttribute("data-virtual-keyboard"),
      };
    });
    assert.equal(layout.keyboardState, null);
    assert.notEqual(layout.navDisplay, "none");
    assert.ok(layout.scrollWidth <= layout.viewport.width);
    for (const [name, box] of Object.entries(layout.boxes)) {
      assert.ok(
        box.top >= -1 &&
          box.bottom <= layout.viewport.height + 1 &&
          box.left >= -1 &&
          box.right <= layout.viewport.width + 1,
        `${name} stays inside the ${size.width}x${size.height} viewport (${JSON.stringify(box)})`,
      );
    }
    if (size.width >= 1024) {
      assert.notEqual(layout.shellPosition, "fixed");
      assert.notEqual(layout.htmlOverflow, "hidden");
      assert.notEqual(layout.bodyOverflow, "hidden");
    }
  }

  // 14. Keyboard behavior: with the virtual keyboard open, Enter inserts a newline
  // and mention suggestions still choose on Enter; the circular send button still
  // sends. Hardware-keyboard Enter (virtual keyboard closed) keeps sending.
  const settle = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__setVisualViewport({ height: 380, offsetTop: 0 }));
  await page.waitForFunction(
    () => document.documentElement.getAttribute("data-virtual-keyboard") === "open",
  );
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  assert.equal(await composer.getAttribute("enterKeyHint"), "enter");
  await composer.fill("@sof");
  await page.getByRole("option").waitFor();
  await composer.press("Enter");
  assert.equal(
    await composer.inputValue(),
    "@sofia ",
    "Enter chooses an open mention suggestion before inserting a newline",
  );
  assert.equal(sentMessages.length, 0);
  // Let position()'s requestAnimationFrame apply the mention caret before replacing the text,
  // otherwise a stale caret can land inside the next value.
  await settle();

  await composer.fill("Line one");
  await settle();
  await composer.press("Enter");
  await page.waitForFunction(
    () => document.querySelector(".composer-input textarea")?.value === "Line one\n",
  );
  await settle();
  await composer.press("End");
  await page.waitForFunction(() => {
    const el = document.querySelector(".composer-input textarea");
    return el && el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
  });
  await composer.type("Line two");
  await page.waitForFunction(
    () => document.querySelector(".composer-input textarea")?.value === "Line one\nLine two",
  );
  await settle();
  assert.equal(await composer.inputValue(), "Line one\nLine two");
  assert.equal(sentMessages.length, 0, "Enter with the virtual keyboard open must not send");
  await composer.press("Shift+Enter");
  await page.waitForFunction(
    () => document.querySelector(".composer-input textarea")?.value === "Line one\nLine two\n",
  );
  await settle();
  await composer.press("End");
  await page.waitForFunction(() => {
    const el = document.querySelector(".composer-input textarea");
    return el && el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
  });
  await composer.type("Line three");
  await page.waitForFunction(
    () =>
      document.querySelector(".composer-input textarea")?.value ===
      "Line one\nLine two\nLine three",
  );
  await settle();
  assert.equal(await composer.inputValue(), "Line one\nLine two\nLine three");

  const buttonSend = page.waitForResponse(
    (res) => res.url().includes("/rest/v1/messages") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await buttonSend;
  await page.waitForFunction(
    () => document.querySelector(".composer-input textarea")?.value === "",
  );
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0]?.content, "Line one\nLine two\nLine three");

  await page.evaluate(() =>
    window.__setVisualViewport({ height: window.innerHeight, offsetTop: 0 }),
  );
  await page.waitForFunction(
    () => document.documentElement.getAttribute("data-virtual-keyboard") === null,
  );
  await composer.fill("Desktop Enter");
  const enterSend = page.waitForResponse(
    (res) => res.url().includes("/rest/v1/messages") && res.request().method() === "POST",
  );
  await composer.press("Enter");
  await enterSend;
  await page.waitForFunction(
    () => document.querySelector(".composer-input textarea")?.value === "",
  );
  assert.equal(sentMessages.length, 2);
  assert.equal(sentMessages[1]?.content, "Desktop Enter");

  // IME composition key events must not trigger a send.
  await composer.fill("Composing");
  await composer.evaluate((element) => {
    for (const init of [
      { key: "Enter", code: "Enter", isComposing: true },
      { key: "Enter", code: "Enter", keyCode: 229, which: 229 },
    ]) {
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          ...init,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  });
  await page.waitForTimeout(100);
  assert.equal(await composer.inputValue(), "Composing");
  assert.equal(sentMessages.length, 2);

  assert.deepEqual(errors, []);
  console.log("PASS: mobile chat frame tracks the visual viewport with the keyboard open.");
} finally {
  await browser.close();
}
