// Shared helpers for the film generator (dev-only; not needed at runtime).
import { CAPTURES, SLOTS, SHOTS, PHASES, STAMPS } from "./film-data.mjs";

export const LAYOUT = {
  v: {
    W: 1080, H: 1920,
    capture: { w: 1170, h: 2532, dir: "vertical" },
    screen: { x: 280, y: 648, w: 520, h: 860 },
    bezel: { x: 252, y: 632, w: 576, h: 892 },
    cab: { x: 150, y: 560, w: 780, h: 1020 },
    marqueeH: 64,
    deck: { top: 964, h: 56 },
    floorTop: 1560,
    whale: { w: 270, h: 184 },
    copyZone: { left: 192, top: 216, width: 696 },
    final: { left: 192, top: 400, width: 696 },
    bubble: { top: 1590, width: 384, R: 496, L: 192 },
    decoSlots: [
      { x: 24, y: 290, s: 62 }, { x: 34, y: 640, s: 76 }, { x: 20, y: 960, s: 58 }, { x: 38, y: 1240, s: 84 },
      { x: 954, y: 270, s: 64 }, { x: 946, y: 600, s: 78 }, { x: 962, y: 910, s: 58 }, { x: 944, y: 1210, s: 82 },
      { x: 944, y: 1740, s: 62 },
    ],
  },
  h: {
    W: 1920, H: 1080,
    capture: { w: 2880, h: 1800, dir: "horizontal" },
    screen: { x: 833, y: 236, w: 854, h: 572 },
    bezel: { x: 813, y: 214, w: 894, h: 610 },
    cab: { x: 760, y: 150, w: 1000, h: 820 },
    marqueeH: 64,
    deck: { top: 676, h: 144 },
    floorTop: 970,
    whale: { w: 260, h: 177 },
    copyZone: { left: 154, top: 168, width: 552, heightZone: 660 },
    final: { left: 520, top: 150, width: 880 },
    bubble: { top: 872, width: 320, R: 430, L: 1120 },
    decoSlots: [
      { x: 22, y: 200, s: 60 }, { x: 40, y: 450, s: 76 }, { x: 26, y: 690, s: 58 },
      { x: 1790, y: 190, s: 62 }, { x: 1808, y: 450, s: 76 }, { x: 1790, y: 690, s: 58 },
      { x: 60, y: 935, s: 56 }, { x: 1782, y: 935, s: 58 },
    ],
  },
};

export const SLOT_POS = {
  v: { L: [200, 1604], R: [610, 1596] },
  h: { L: [150, 838], R: [1480, 838] },
};

export const OVERLAY_ID = { v: "overlay", h: "h-overlay" };
export const shotId = (fmt, n) => ({ v: `s${String(n).padStart(2, "0")}`, h: `h-s${String(n).padStart(2, "0")}` }[fmt]);
export const shotFile = (fmt, n) => `compositions/${fmt}/s${String(n).padStart(2, "0")}.html`;

export function fontCss() {
  const rangeLatin = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
  const rangeExt = "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
  return `
    @font-face {
      font-family: "Pixelify Sans";
      src: url("assets/fonts/pixelify-sans-latin.woff2") format("woff2");
      font-weight: 400 700;
      font-style: normal;
      font-display: block;
      unicode-range: ${rangeLatin};
    }
    @font-face {
      font-family: "Pixelify Sans";
      src: url("assets/fonts/pixelify-sans-latin-ext.woff2") format("woff2");
      font-weight: 400 700;
      font-style: normal;
      font-display: block;
      unicode-range: ${rangeExt};
    }
    @font-face {
      font-family: "Press Start 2P";
      src: url("assets/fonts/press-start-2p-latin.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
      font-display: block;
      unicode-range: ${rangeLatin};
    }
    @font-face {
      font-family: "Press Start 2P";
      src: url("assets/fonts/press-start-2p-latin-ext.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
      font-display: block;
      unicode-range: ${rangeExt};
    }`;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const themeStyle = (theme) =>
  `--sky1:${theme.sky1};--sky2:${theme.sky2};--acc:${theme.acc};--acc2:${theme.acc2};--cab:${theme.cab};--cabD:${theme.cabD};--fl1:${theme.fl1};--fl2:${theme.fl2};--mk1:${theme.mk1};--mk2:${theme.mk2};`;

// Parses *gold*, _cyan_ and | line breaks into spans; returns size + html.
export function titleParts(title, fmt, opts = {}) {
  const lines = title.split("|");
  const maxLen = Math.max(...lines.map((l) => l.replace(/[*_]/g, "").length));
  const w = opts.maxW ?? (fmt === "v" ? 636 : 492);
  const lo = opts.min ?? (fmt === "v" ? 54 : 42);
  const hi = opts.max ?? (fmt === "v" ? 92 : 74);
  const size = clamp(Math.floor(w / (maxLen * 0.58)), lo, hi);
  const html = lines
    .map((line) => {
      let out = "";
      let mode = null;
      for (const ch of line) {
        if (ch === "*" || ch === "_") {
          const next = ch === "*" ? "gold" : "cyan";
          if (mode === next) {
            out += "</span>";
            mode = null;
          } else {
            if (mode) out += "</span>";
            out += `<span class="t-${next}">`;
            mode = next;
          }
        } else {
          out += ch === " " ? " " : esc(ch);
        }
      }
      if (mode) out += "</span>";
      return out;
    })
    .join("<br>");
  return { size, html };
}

export function stampFor(phaseId) {
  return STAMPS.find((s) => s.phase === phaseId) || null;
}

// Camera placement inside the screen window for a shot's cam keyframes.
export function camPlacement(fmt, cam) {
  const L = LAYOUT[fmt];
  const win = L.screen;
  const capAspect = L.capture.w / L.capture.h;
  const baseW = Math.max(win.w, win.h * capAspect);
  const baseH = baseW / capAspect;
  const at = (s, fx, fy) => {
    const cw = baseW * s;
    const ch = baseH * s;
    const halfU = win.w / (2 * cw);
    const halfV = win.h / (2 * ch);
    const fxc = clamp(fx, halfU, 1 - halfU);
    const fyc = clamp(fy, halfV, 1 - halfV);
    // Offset so the focus point (fxc, fyc) lands at the window center.
    return { x: Math.round((0.5 - fxc) * cw * 10) / 10, y: Math.round((0.5 - fyc) * ch * 10) / 10, scale: s };
  };
  return {
    baseW: Math.round(baseW * 10) / 10,
    baseH: Math.round(baseH * 10) / 10,
    from: at(cam.s[0], cam.fx[0], cam.fy[0]),
    to: at(cam.s[1], cam.fx[1], cam.fy[1]),
  };
}

// Whale motion descriptor parsing. Returns { segs: [{t0,t1,slot0,slot1}], startSlot, endSlot }.
export function whaleMoves(shot) {
  const w = shot.w;
  const dur = shot.dur;
  if (w === "L" || w === "R") return [{ t0: shot.start, t1: shot.start + dur, s0: w, s1: w }];
  if (w === "L>R" || w === "R>L") {
    const [a, b] = w.split(">");
    return [{ t0: shot.start, t1: shot.start + dur, s0: a, s1: b }];
  }
  const m = /^([LR])\|([LR])@([0-9.]+)$/.exec(w);
  if (!m) throw new Error(`bad whale descriptor: ${w}`);
  const split = shot.start + dur * Number(m[3]);
  return [
    { t0: shot.start, t1: split, s0: m[1], s1: m[1] },
    { t0: split, t1: shot.start + dur, s0: m[1], s1: m[2] },
  ];
}

// Whale slot at absolute time t (assumes bubbles fall inside holds).
export function whaleSlotAt(t) {
  for (const shot of SHOTS) {
    if (t >= shot.start - 1e-6 && t < shot.start + shot.dur - 1e-6) {
      const moves = whaleMoves(shot);
      const local = t - shot.start;
      for (const m of moves) {
        if (t >= m.t0 - 1e-6 && t <= m.t1 + 1e-6) {
          const a = SLOTS.v[m.s0];
          const b = SLOTS.v[m.s1];
          if (m.s0 === m.s1) return m.s0;
          // Midpoint of a move: callers should only query holds.
          return local >= 0 ? m.s1 : m.s0;
        }
      }
      return moves[moves.length - 1].s1;
    }
  }
  return "L";
}

export function bubbleDock(b) {
  const mid = (b.t0 + b.t1) / 2;
  const slot = whaleSlotAt(mid);
  return slot === "L" ? "R" : "L";
}

export function capturePath(fmt, cap) {
  return `assets/${LAYOUT[fmt].capture.dir}/${CAPTURES[cap]}.png`;
}

export { PHASES, SHOTS, STAMPS, SLOTS, CAPTURES };
