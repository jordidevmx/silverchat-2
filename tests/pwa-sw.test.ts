import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { registerServiceWorker, UPDATE_POLL_INTERVAL_MS } from "../src/pwa/registerSW.ts";

const root = resolve(import.meta.dirname, "..");

function loadSwCustom(options: {
  origin?: string;
  windowClients?: Array<{
    url: string;
    visibilityState?: string;
    focused?: boolean;
    navigate?: (url: string) => Promise<unknown>;
    focus?: () => Promise<unknown>;
  }>;
}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const notifications: Array<{ title: string; opts: Record<string, unknown> }> = [];
  const openedUrls: string[] = [];
  const origin = options.origin ?? "https://silverchat.example";
  const windowClients = options.windowClients ?? [];

  const selfMock = {
    location: { origin },
    addEventListener(type: string, handler: (event: unknown) => void) {
      listeners.set(type, handler);
    },
    registration: {
      async showNotification(title: string, opts: Record<string, unknown>) {
        notifications.push({ title, opts });
      },
    },
    clients: {
      async matchAll() {
        return windowClients;
      },
      async openWindow(url: string) {
        openedUrls.push(url);
        return { url };
      },
    },
  };

  const script = readFileSync(resolve(root, "public/sw-custom.js"), "utf8");
  vm.runInNewContext(script, { self: selfMock, URL });
  return { listeners, notifications, openedUrls };
}

test("sw-custom.js suppresses system notification while an app window is visible or focused", async () => {
  const { listeners, notifications } = loadSwCustom({
    windowClients: [
      { url: "https://silverchat.example/chats/c1", visibilityState: "visible", focused: false },
    ],
  });
  const pushHandler = listeners.get("push");
  assert.ok(pushHandler, "push handler must be registered");

  let pending: Promise<unknown> | undefined;
  pushHandler({
    data: {
      json: () => ({ title: "New message", body: "Hello", tag: "c1", data: { url: "/chats/c1" } }),
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;
  assert.equal(notifications.length, 0);
});

test("sw-custom.js shows notification with safe defaults when app is closed or hidden", async () => {
  const { listeners, notifications } = loadSwCustom({
    windowClients: [
      { url: "https://silverchat.example/chats", visibilityState: "hidden", focused: false },
    ],
  });
  const pushHandler = listeners.get("push");
  assert.ok(pushHandler);

  let pending: Promise<unknown> | undefined;
  pushHandler({
    data: {
      json: () => ({
        title: "New message from Sofia",
        body: "Hey!",
        tag: "chat-42",
        data: { url: "/chats/chat-42" },
      }),
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;

  assert.equal(notifications.length, 1);
  assert.equal(notifications[0]?.title, "New message from Sofia");
  assert.equal(notifications[0]?.opts.body, "Hey!");
  assert.equal(notifications[0]?.opts.tag, "chat-42");
  assert.equal(notifications[0]?.opts.icon, "/android-chrome-192x192.png");
  assert.equal(notifications[0]?.opts.badge, "/android-chrome-192x192.png");
  assert.deepEqual(notifications[0]?.opts.data, { url: "/chats/chat-42" });
});

test("sw-custom.js notificationclick navigates existing window, opens new window, and rejects external URLs", async () => {
  const navigated: string[] = [];
  let focusedCount = 0;
  let closedCount = 0;

  const existing = loadSwCustom({
    windowClients: [
      {
        url: "https://silverchat.example/chats",
        visibilityState: "hidden",
        async navigate(u: string) {
          navigated.push(u);
        },
        async focus() {
          focusedCount++;
        },
      },
    ],
  });

  let pending: Promise<unknown> | undefined;
  existing.listeners.get("notificationclick")?.({
    notification: {
      data: { url: "/chats/chat-99" },
      close() {
        closedCount++;
      },
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;
  assert.equal(closedCount, 1);
  assert.deepEqual(navigated, ["/chats/chat-99"]);
  assert.equal(focusedCount, 1);

  // No window open + malicious external URL falls back to /chats.
  const external = loadSwCustom({ windowClients: [] });
  external.listeners.get("notificationclick")?.({
    notification: {
      data: { url: "https://evil.example/phish" },
      close() {},
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;
  assert.deepEqual(external.openedUrls, ["/chats"]);

  // Protocol-relative URL also falls back to /chats.
  const protoRel = loadSwCustom({ windowClients: [] });
  protoRel.listeners.get("notificationclick")?.({
    notification: {
      data: { url: "//evil.example/phish" },
      close() {},
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;
  assert.deepEqual(protoRel.openedUrls, ["/chats"]);

  // Backslash WHATWG URL bypass (/\evil.example) also falls back to /chats.
  const backslashBypass = loadSwCustom({ windowClients: [] });
  backslashBypass.listeners.get("notificationclick")?.({
    notification: {
      data: { url: "/\\evil.example/phish" },
      close() {},
    },
    waitUntil(p: Promise<unknown>) {
      pending = p;
    },
  });
  await pending;
  assert.deepEqual(backslashBypass.openedUrls, ["/chats"]);
});

test("registerServiceWorker skips non-prod and handles waiting -> messageSkipWaiting -> controlling reload", async () => {
  let constructed = 0;
  registerServiceWorker(() => {}, {
    isProd: false,
    hasServiceWorker: true,
    createWorkbox: () => {
      constructed++;
      throw new Error("should not run outside prod");
    },
  });
  assert.equal(constructed, 0);

  const wbListeners = new Map<string, Array<() => void>>();
  let skipWaitingCalls = 0;
  let registerCalls = 0;
  let reloadCalls = 0;

  let capturedApply: (() => Promise<void>) | undefined;
  const dispose = registerServiceWorker(
    (applyUpdate) => {
      capturedApply = applyUpdate;
    },
    {
      isProd: true,
      hasServiceWorker: true,
      reload: () => {
        reloadCalls++;
      },
      setIntervalFn: () => 1,
      clearIntervalFn: () => {},
      createWorkbox: () => ({
        addEventListener(event: string, listener: () => void) {
          const list = wbListeners.get(event) ?? [];
          list.push(listener);
          wbListeners.set(event, list);
        },
        messageSkipWaiting() {
          skipWaitingCalls++;
          for (const fn of wbListeners.get("controlling") ?? []) fn();
        },
        async register() {
          registerCalls++;
          return { update: async () => {} } as unknown as ServiceWorkerRegistration;
        },
      }),
    },
  );

  assert.equal(registerCalls, 1);
  for (const fn of wbListeners.get("waiting") ?? []) fn();
  assert.ok(capturedApply, "onUpdateReady must receive applyUpdate callback");

  await capturedApply();
  assert.equal(skipWaitingCalls, 1);
  assert.equal(reloadCalls, 1);
  dispose();
});

test("registerServiceWorker checks for updates on focus, visibility and reconnect", () => {
  assert.equal(UPDATE_POLL_INTERVAL_MS, 15 * 60 * 1000);
  const source = readFileSync(resolve(root, "src/pwa/registerSW.ts"), "utf8");
  assert.match(source, /visibilitychange/);
  assert.match(source, /"focus"/);
  assert.match(source, /"online"/);
  assert.match(source, /registration\??\.update/);
  assert.match(source, /removeEventListener/);
});

test("lifecycle triggers call registration.update and dispose removes them", async () => {
  const documentListeners = new Map<string, () => void>();
  const windowListeners = new Map<string, () => void>();
  const removed: string[] = [];
  const fakeDocument = {
    visibilityState: "visible",
    addEventListener(type: string, handler: () => void) {
      documentListeners.set(type, handler);
    },
    removeEventListener(type: string) {
      removed.push(`document:${type}`);
      documentListeners.delete(type);
    },
  };
  const fakeWindow = {
    addEventListener(type: string, handler: () => void) {
      windowListeners.set(type, handler);
    },
    removeEventListener(type: string) {
      removed.push(`window:${type}`);
      windowListeners.delete(type);
    },
  };
  Object.defineProperty(globalThis, "document", { value: fakeDocument, configurable: true });
  Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true });
  try {
    let updateCalls = 0;
    let intervalHandler: (() => void) | undefined;
    let cleared = false;
    const dispose = registerServiceWorker(() => {}, {
      isProd: true,
      hasServiceWorker: true,
      setIntervalFn: (handler) => {
        intervalHandler = handler;
        return 1;
      },
      clearIntervalFn: () => {
        cleared = true;
      },
      createWorkbox: () => ({
        addEventListener() {},
        messageSkipWaiting() {},
        async register() {
          return {
            update: async () => {
              updateCalls++;
            },
          } as unknown as ServiceWorkerRegistration;
        },
      }),
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(documentListeners.has("visibilitychange"));
    assert.ok(windowListeners.has("focus"));
    assert.ok(windowListeners.has("online"));

    documentListeners.get("visibilitychange")?.();
    assert.equal(updateCalls, 1);
    fakeDocument.visibilityState = "hidden";
    documentListeners.get("visibilitychange")?.();
    assert.equal(updateCalls, 1);
    windowListeners.get("focus")?.();
    assert.equal(updateCalls, 2);
    windowListeners.get("online")?.();
    assert.equal(updateCalls, 3);
    intervalHandler?.();
    assert.equal(updateCalls, 4);

    const focusHandler = windowListeners.get("focus");
    dispose();
    assert.equal(cleared, true);
    assert.deepEqual(
      [...removed].sort(),
      ["document:visibilitychange", "window:focus", "window:online"],
      "dispose must remove every lifecycle listener",
    );
    focusHandler?.();
    assert.equal(updateCalls, 4, "disposed registrations must not poll again");
  } finally {
    delete (globalThis as { document?: unknown }).document;
    delete (globalThis as { window?: unknown }).window;
  }
});

test("a disposed registration never attaches lifecycle checks", async () => {
  const documentListeners = new Map<string, () => void>();
  const windowListeners = new Map<string, () => void>();
  const fakeDocument = {
    visibilityState: "visible",
    addEventListener(type: string, handler: () => void) {
      documentListeners.set(type, handler);
    },
    removeEventListener() {},
  };
  const fakeWindow = {
    addEventListener(type: string, handler: () => void) {
      windowListeners.set(type, handler);
    },
    removeEventListener() {},
  };
  Object.defineProperty(globalThis, "document", { value: fakeDocument, configurable: true });
  Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true });
  try {
    let resolveRegister: ((registration: ServiceWorkerRegistration) => void) | undefined;
    let intervalCalls = 0;
    const dispose = registerServiceWorker(() => {}, {
      isProd: true,
      hasServiceWorker: true,
      setIntervalFn: () => {
        intervalCalls++;
        return 1;
      },
      clearIntervalFn: () => {},
      createWorkbox: () => ({
        addEventListener() {},
        messageSkipWaiting() {},
        register: () =>
          new Promise<ServiceWorkerRegistration>((resolve) => {
            resolveRegister = resolve;
          }),
      }),
    });

    dispose();
    resolveRegister?.({ update: async () => {} } as unknown as ServiceWorkerRegistration);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(intervalCalls, 0);
    assert.equal(documentListeners.size, 0);
    assert.equal(windowListeners.size, 0);
  } finally {
    delete (globalThis as { document?: unknown }).document;
    delete (globalThis as { window?: unknown }).window;
  }
});

function pngSize(filePath: string) {
  const bytes = readFileSync(filePath);
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", `Not a PNG: ${filePath}`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

const MANIFESTS = [
  {
    file: "public/manifest.json",
    lang: "en",
    name: "SilverChat — Privacy-first messaging",
    description: "Privacy-first messaging for the conversations that matter.",
    themeColor: "#0082ff",
    backgroundColor: "#eff2f6",
  },
  {
    file: "public/manifest.es.json",
    lang: "es",
    name: "SilverChat — Mensajería privada",
    description: "Mensajería privada para las conversaciones que importan.",
    themeColor: "#0082ff",
    backgroundColor: "#eff2f6",
  },
  {
    file: "public/manifest-dark.json",
    lang: "en",
    name: "SilverChat — Privacy-first messaging",
    description: "Privacy-first messaging for the conversations that matter.",
    themeColor: "#00a0ff",
    backgroundColor: "#090e13",
  },
  {
    file: "public/manifest-dark.es.json",
    lang: "es",
    name: "SilverChat — Mensajería privada",
    description: "Mensajería privada para las conversaciones que importan.",
    themeColor: "#00a0ff",
    backgroundColor: "#090e13",
  },
] as const;

for (const expected of MANIFESTS) {
  test(`${expected.file} is localized, declares its theme colors, and references valid assets`, () => {
    const manifest = JSON.parse(readFileSync(resolve(root, expected.file), "utf8")) as {
      name: string;
      lang: string;
      description: string;
      theme_color: string;
      background_color: string;
      display: string;
      scope?: string;
      icons: Array<{ src: string }>;
      screenshots?: Array<{ src: string; sizes: string }>;
      shortcuts?: Array<{ url: string; icons?: Array<{ src: string }> }>;
    };

    assert.equal(manifest.name, expected.name);
    assert.equal(manifest.description, expected.description);
    assert.equal(manifest.lang, expected.lang);
    assert.equal(manifest.theme_color, expected.themeColor);
    assert.equal(manifest.background_color, expected.backgroundColor);
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.scope, "/");
    assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 2);

    const paths = [
      ...manifest.icons.map((i) => i.src),
      ...(manifest.screenshots ?? []).map((s) => s.src),
      ...(manifest.shortcuts ?? []).flatMap((sc) => (sc.icons ?? []).map((i) => i.src)),
    ];
    for (const p of paths) {
      assert.ok(p.startsWith("/"), `Asset path must be root-relative: ${p}`);
      assert.ok(existsSync(resolve(root, "public", p.slice(1))), `Missing public asset: ${p}`);
    }

    for (const screenshot of manifest.screenshots ?? []) {
      const actual = pngSize(resolve(root, "public", screenshot.src.slice(1)));
      assert.equal(
        `${actual.width}x${actual.height}`,
        screenshot.sizes,
        `Screenshot size mismatch for ${screenshot.src}`,
      );
    }
  });
}

test("vite.config.ts does not define a dead app-shell NetworkFirst rule shadowed by navigateFallback", () => {
  const cfg = readFileSync(resolve(root, "vite.config.ts"), "utf8");
  assert.equal(cfg.includes('navigateFallback: "/index.html"'), true);
  assert.equal(
    cfg.includes('cacheName: "app-shell"'),
    false,
    "app-shell NetworkFirst runtimeCaching is shadowed by Workbox NavigationRoute and must be removed",
  );
  assert.equal(
    cfg.includes("clientsClaim: true"),
    true,
    "Workbox must claim first-visit clients immediately so offline reloads work without an extra online reload",
  );
  assert.equal(
    cfg.includes("skipWaiting: true"),
    false,
    "Updates must remain prompt-driven (no forced skipWaiting)",
  );
});
