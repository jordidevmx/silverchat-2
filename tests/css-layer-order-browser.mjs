// Real Chromium verification that Tailwind's preflight (@layer base) never
// outranks the app's custom component styles (@layer components) in the
// production build.
//
// Regression guard for the PR #115 fallout: Rolldown emitted a shared CSS
// chunk (chat-menu-surface) whose <link> precedes the entry stylesheet, so
// `@layer components` was registered before `@layer base` and the preflight
// reset (margin/padding/border/border-radius) overrode every custom rule.
// The bug only manifests in built CSS chunks, so this suite builds the app
// and probes computed styles against `vite preview` (no auth required: the
// probe elements are injected into the landing page, which loads the same
// stylesheet links as the authenticated shell).
//
// Usage:
//   node tests/css-layer-order-browser.mjs            # build + preview + probe
//   TEST_BASE_URL=http://127.0.0.1:4173 node tests/css-layer-order-browser.mjs
//     (skip build/preview and probe an already-served production build)
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { launchBrowser } from "./lib/browser.mjs";

const root = process.cwd();
const externalBaseUrl = process.env.TEST_BASE_URL ?? process.env.UI_BASE_URL;
const previewPort = 4173;
const baseUrl = externalBaseUrl ?? `http://127.0.0.1:${previewPort}`;

function runNode(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  assert.equal(result.status, 0, `command failed: node ${args.join(" ")}`);
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`server did not become ready: ${url}`);
}

let preview = null;
let browser = null;
try {
  if (!externalBaseUrl) {
    runNode([join(root, "node_modules/typescript/bin/tsc"), "-b"]);
    runNode([join(root, "node_modules/vite/bin/vite.js"), "build"]);
    assert.ok(existsSync(join(root, "dist/index.html")), "dist/index.html missing after build");
    preview = spawn(
      process.execPath,
      [
        join(root, "node_modules/vite/bin/vite.js"),
        "preview",
        "--port",
        String(previewPort),
        "--strictPort",
      ],
      { cwd: root, stdio: "ignore" },
    );
    await waitForServer(baseUrl, 30_000);
  }

  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 60_000 });

  const sheets = await page.evaluate(() =>
    [...document.styleSheets].map((sheet) => sheet.href?.split("/").pop() ?? "inline"),
  );
  console.log("loaded stylesheets:", sheets.join(", "));

  const probe = await page.evaluate(() => {
    const measure = (element) => {
      const styles = getComputedStyle(element);
      return {
        padding: styles.padding,
        borderRadius: styles.borderRadius,
        marginLeft: styles.marginLeft,
        backgroundColor: styles.backgroundColor,
      };
    };

    // .sidebar-actions declares padding: 12px 16px in @layer components.
    const actions = document.createElement("div");
    actions.className = "sidebar-actions";
    document.body.appendChild(actions);
    const actionsStyles = measure(actions);

    // .sidebar-actions .install-button declares border-radius: 999px and a
    // non-transparent background in @layer components.
    const install = document.createElement("button");
    install.className = "install-button";
    actions.appendChild(install);
    const installStyles = measure(install);
    actions.remove();

    // .app-shell > .authenticated-content declares margin-left:
    // var(--shell-rail-width) = 68px at desktop widths in @layer components.
    const shell = document.createElement("div");
    shell.className = "app-shell";
    const content = document.createElement("div");
    content.className = "authenticated-content";
    shell.appendChild(content);
    document.body.appendChild(shell);
    const contentStyles = measure(content);
    shell.remove();

    return { actionsStyles, installStyles, contentStyles };
  });

  assert.equal(
    probe.actionsStyles.padding,
    "12px 16px",
    "preflight outranks @layer components: .sidebar-actions padding was reset (cascade layer order inverted)",
  );
  assert.equal(
    probe.installStyles.borderRadius,
    "999px",
    "preflight outranks @layer components: .install-button lost its pill radius",
  );
  assert.notEqual(
    probe.installStyles.backgroundColor,
    "rgba(0, 0, 0, 0)",
    "preflight outranks @layer components: .install-button background was reset to transparent",
  );
  assert.equal(
    probe.contentStyles.marginLeft,
    "68px",
    "preflight outranks @layer components: .authenticated-content lost the rail offset (sidebar overlaps content)",
  );

  console.log("css-layer-order-browser: PASS");
} finally {
  if (browser) await browser.close();
  if (preview) preview.kill();
}
