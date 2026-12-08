#!/usr/bin/env node
/**
 * Renders the language-neutral PWA install screenshots:
 *   public/screenshots/pwa-wide.png   (1280x720)
 *   public/screenshots/pwa-narrow.png (720x1280)
 *
 * They intentionally show only the SilverChat lockup, centered, instead of an
 * English app capture. The browser owns the install dialog layout, so this is
 * the most we can control: the preview itself stays on-brand in every language.
 *
 * Rendering goes through headless Chrome, matching scripts/generate-og-image.mjs.
 * Usage: node scripts/generate-pwa-screenshots.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const BADGE = join(ROOT, "public", "icons", "icon-512x512.png");
const FONT = join(
  ROOT,
  "node_modules",
  "@fontsource-variable",
  "inter",
  "files",
  "inter-latin-wght-normal.woff2",
);

const SCREENSHOTS = [
  { output: join(ROOT, "public", "screenshots", "pwa-wide.png"), width: 1280, height: 720 },
  { output: join(ROOT, "public", "screenshots", "pwa-narrow.png"), width: 720, height: 1280 },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function findChrome() {
  const found = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      `No Chrome/Chromium binary found. Set CHROME_PATH to the browser executable. Tried:\n${CHROME_CANDIDATES.join("\n")}`,
    );
  }
  return found;
}

const toDataUri = (filePath, mimeType) =>
  `data:${mimeType};base64,${readFileSync(filePath).toString("base64")}`;

function buildHtml(width, height) {
  const badge = toDataUri(BADGE, "image/png");
  const font = toDataUri(FONT, "font/woff2");
  const narrow = height > width;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "Inter";
        src: url("${font}") format("woff2");
        font-weight: 100 900;
        font-style: normal;
        font-display: block;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${width}px; height: ${height}px; overflow: hidden; }
      body {
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: "Inter", system-ui, sans-serif;
        background: #0b0f16;
        color: #f4f7fb;
        position: relative;
      }
      body::before {
        content: "";
        position: absolute;
        inset: -20%;
        background: radial-gradient(
          closest-side,
          rgba(0, 130, 255, 0.24),
          rgba(89, 72, 255, 0.1) 55%,
          transparent 100%
        );
      }
      .lockup {
        position: relative;
        display: flex;
        align-items: center;
        gap: ${narrow ? "44px" : "52px"};
        flex-direction: ${narrow ? "column" : "row"};
        text-align: center;
      }
      .badge {
        width: ${narrow ? "196px" : "168px"};
        height: ${narrow ? "196px" : "168px"};
        filter: drop-shadow(0 24px 48px rgba(0, 130, 255, 0.28));
      }
      .wordmark {
        font-size: ${narrow ? "76px" : "104px"};
        font-weight: 700;
        letter-spacing: -0.04em;
        line-height: 1;
        white-space: nowrap;
      }
      .wordmark .chat { color: #3aa4ff; }
    </style>
  </head>
  <body>
    <main class="lockup">
      <img class="badge" src="${badge}" alt="" />
      <div class="wordmark">Silver<span class="chat">Chat</span></div>
    </main>
  </body>
</html>
`;
}

const chrome = findChrome();
const workDir = mkdtempSync(join(tmpdir(), "silverchat-pwa-screenshots-"));
try {
  for (const { output, width, height } of SCREENSHOTS) {
    const htmlPath = join(workDir, `pwa-${width}x${height}.html`);
    const shotPath = join(workDir, `pwa-${width}x${height}.png`);
    writeFileSync(htmlPath, buildHtml(width, height), "utf8");

    execFileSync(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--screenshot=${shotPath}`,
        `--window-size=${width},${height}`,
        `--user-data-dir=${join(workDir, `profile-${width}`)}`,
        htmlPath,
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );

    if (!existsSync(shotPath)) {
      throw new Error(`Chrome did not produce ${output}`);
    }
    writeFileSync(output, readFileSync(shotPath));
    console.log(`Wrote ${output} (${width}x${height})`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
