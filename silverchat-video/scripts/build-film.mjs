// Dev-only generator: emits the full v2 film (both masters) into the project.
//   node scripts/build-film.mjs
import { mkdirSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DURATION, FPS, SHOTS } from "./film-data.mjs";
import { LAYOUT, OVERLAY_ID, shotFile, shotId, fontCss } from "./film-html.mjs";
import { buildShot } from "./build-shots.mjs";
import { buildOverlay } from "./build-overlay.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO_SRC = "assets/music/silverchat-16bit-celebration.mp3";
export const ROOT_FILES = { v: "index.html", h: "compositions/horizontal.html" };

function rootHtml(fmt) {
  const L = LAYOUT[fmt];
  const v = fmt === "v";
  const clips = SHOTS.map((shot) => {
    const id = shotId(fmt, shot.n);
    return `      <div id="${id}" class="clip" data-composition-id="${id}" data-composition-src="${shotFile(fmt, shot.n)}" data-start="${shot.start}" data-duration="${shot.dur}" data-track-index="1" data-track-kind="graphics" data-width="${L.W}" data-height="${L.H}"></div>`;
  }).join("\n");

  return `<!doctype html>
<html lang="es" data-resolution="${v ? "portrait" : "landscape"}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${L.W}, height=${L.H}" />
    <title>SilverChat · 90 s · 16-Bit Celebration${v ? "" : " (horizontal)"}</title>
    <script src="assets/vendor/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${L.W}px; height: ${L.H}px; overflow: hidden; background: #0a0e14; }
      #root { position: relative; width: ${L.W}px; height: ${L.H}px; overflow: hidden; background: #0a0e14; }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${DURATION}"
      data-width="${L.W}"
      data-height="${L.H}"
      data-fps="${FPS}"
    >
${clips}
      <div id="${OVERLAY_ID[fmt]}" class="clip" data-composition-id="${OVERLAY_ID[fmt]}" data-composition-src="compositions/${fmt}/overlay.html" data-start="0" data-duration="${DURATION}" data-track-index="2" data-track-kind="graphics" data-width="${L.W}" data-height="${L.H}"></div>
      <audio id="bgm" class="clip" src="${AUDIO_SRC}" data-start="0" data-duration="${DURATION}" data-volume="1" data-track-index="0" data-timeline-role="music"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      var mainTl = gsap.timeline({ paused: true });
      mainTl.to({}, { duration: ${DURATION} }, 0);
      window.__timelines["main"] = mainTl;
    </script>
  </body>
</html>
`;
}

function write(rel, content) {
  const abs = join(ROOT, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, "utf8");
  return content.length;
}

function cleanDir(fmt) {
  const dir = join(ROOT, "compositions", fmt);
  if (!existsSync(dir)) return [];
  const keep = new Set(["overlay.html", ...SHOTS.map((s) => `s${String(s.n).padStart(2, "0")}.html`)]);
  const removed = [];
  for (const f of readdirSync(dir)) {
    if (f.endsWith(".html") && !keep.has(f)) {
      rmSync(join(dir, f));
      removed.push(f);
    }
  }
  return removed;
}

let bytes = 0;
for (const fmt of ["v", "h"]) {
  for (const shot of SHOTS) bytes += write(shotFile(fmt, shot.n), buildShot(fmt, shot));
  bytes += write(`compositions/${fmt}/overlay.html`, buildOverlay(fmt));
  bytes += write(ROOT_FILES[fmt], rootHtml(fmt));
  const removed = cleanDir(fmt);
  console.log(`[${fmt}] 48 shots + overlay + root written; removed old: ${removed.join(", ") || "none"}`);
}
console.log(`done: ${bytes} bytes emitted`);
