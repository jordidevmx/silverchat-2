// Generates the original pixel-art mascot (blue whale) and pixel icons as SVG sprites.
// Deterministic, dev-only; outputs are committed under assets/sprites/.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "..", "assets", "sprites");
mkdirSync(outDir, { recursive: true });

const PAL = {
  O: "#0B1230", // dark outline
  K: "#0A0E14", // face ink
  B: "#4D6BFE", // whale body
  b: "#3552D6", // whale shade
  H: "#7D95FF", // whale highlight
  L: "#C9D8FF", // belly light
  l: "#9AB2FF", // belly shade
  W: "#FFFFFF",
  P: "#FF8FB8", // blush
  C: "#38BDF8", // cyan
  c: "#9FE8FF",
  G: "#FFD23F", // gold
  g: "#C98A12",
  R: "#FF4D8D", // pink/red
  r: "#C22E68",
  V: "#8B5CF6", // purple
  v: "#5B34C4",
  E: "#3DFF8B", // lime
  e: "#22B866",
  D: "#2A3570", // dark accessory
  M: "#9FE8FF", // glass
  T: "#FF8A3D", // orange
  t: "#C25A12",
  N: "#FFE9B0", // cream
  n: "#D9B25C",
};

class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Array(w * h).fill(null);
  }
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x, y, key) {
    if (!this.inside(x, y) || !key) return;
    this.d[y * this.w + x] = PAL[key] || key;
  }
  clear(x, y) {
    if (this.inside(x, y)) this.d[y * this.w + x] = null;
  }
  get(x, y) {
    if (!this.inside(x, y)) return null;
    return this.d[y * this.w + x];
  }
  rect(x, y, w, h, key) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, key);
  }
  ellipse(cx, cy, rx, ry, key) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, key);
      }
    }
  }
  poly(points, key) {
    const inside = (px, py) => {
      let hit = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
      }
      return hit;
    };
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (inside(x + 0.5, y + 0.5)) this.set(x, y, key);
      }
    }
  }
  line(x0, y0, x1, y1, key, thick = 1) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      for (let ty = 0; ty < thick; ty++) for (let tx = 0; tx < thick; tx++) this.set(x + tx, y + ty, key);
    }
  }
  ring(cx, cy, rMin, rMax, key) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d >= rMin && d <= rMax) this.set(x, y, key);
      }
    }
  }
  blit(src, dx = 0, dy = 0) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y);
        if (c) this.set(x + dx, y + dy, c);
      }
    }
  }
  recolor(pred, key) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c && pred(x, y, c)) this.set(x, y, key);
      }
    }
  }
  outline(key = "O", diagonal = true) {
    const src = this.d.slice();
    const at = (x, y) => (this.inside(x, y) ? src[y * this.w + x] : null);
    const dirs = diagonal
      ? [
          [-1, -1],
          [0, -1],
          [1, -1],
          [-1, 0],
          [1, 0],
          [-1, 1],
          [0, 1],
          [1, 1],
        ]
      : [
          [0, -1],
          [-1, 0],
          [1, 0],
          [0, 1],
        ];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (at(x, y)) continue;
        if (dirs.some(([dx, dy]) => at(x + dx, y + dy))) this.set(x, y, key);
      }
    }
  }
  toSvg() {
    const rects = [];
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.get(x, y);
        if (!c) {
          x++;
          continue;
        }
        let len = 1;
        while (x + len < this.w && this.get(x + len, y) === c) len++;
        rects.push(`<rect x="${x}" y="${y}" width="${len}" height="1" fill="${c}"/>`);
        x += len;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" shape-rendering="crispEdges">${rects.join("")}</svg>\n`;
  }
}

// ---------------------------------------------------------------------------
// Whale (44 x 30 grid, facing right)
// ---------------------------------------------------------------------------
const TAIL = {
  normal: {
    upper: [[8, 14], [5, 10], [3, 6], [5, 6], [9, 10], [11, 13]],
    lower: [[8, 18], [5, 22], [3, 26], [5, 26], [9, 22], [11, 19]],
  },
  up: {
    upper: [[8, 14], [5, 9], [3, 4], [5, 4], [10, 9], [11, 13]],
    lower: [[8, 18], [5, 20], [4, 22], [6, 23], [9, 21], [11, 19]],
  },
  down: {
    upper: [[8, 14], [6, 11], [4, 9], [5, 8], [9, 11], [11, 13]],
    lower: [[8, 18], [5, 24], [3, 27], [5, 28], [9, 23], [11, 19]],
  },
};

const SPOUT = {
  none: [],
  small: [[27, 7, "C"], [28, 6, "C"], [29, 6, "W"], [26, 5, "C"], [27, 5, "C"], [28, 5, "C"], [30, 5, "c"]],
  normal: [
    [27, 7, "C"], [28, 7, "W"], [26, 6, "C"], [27, 6, "C"], [28, 6, "C"], [29, 6, "C"],
    [25, 5, "c"], [26, 5, "W"], [27, 5, "C"], [28, 5, "C"], [29, 5, "W"], [30, 5, "c"], [27, 4, "C"],
  ],
  big: [
    [27, 8, "W"], [28, 8, "W"], [25, 7, "C"], [26, 7, "C"], [27, 7, "W"], [28, 7, "W"], [29, 7, "C"], [30, 7, "C"],
    [24, 6, "c"], [25, 6, "W"], [26, 6, "C"], [27, 6, "C"], [28, 6, "C"], [29, 6, "C"], [30, 6, "W"], [31, 6, "c"],
    [23, 5, "C"], [24, 5, "c"], [31, 5, "c"], [32, 5, "C"], [24, 4, "C"], [31, 4, "C"], [23, 3, "c"], [32, 3, "c"],
  ],
};

function plus(p, x, y, key, alt = "W") {
  p.set(x, y, alt);
  p.set(x - 1, y, key);
  p.set(x + 1, y, key);
  p.set(x, y - 1, key);
  p.set(x, y + 1, key);
}

function drawWhale(pose) {
  const p = new Pix(44, 30);
  const ink = new Pix(44, 30);
  const tail = TAIL[pose.tail || "normal"];

  // Body with belly + dithered highlight.
  const body = new Pix(44, 30);
  body.ellipse(23, 16, 13.5, 7.3, "B");
  body.ellipse(29, 15.5, 8.5, 7.4, "B");
  body.recolor((x, y) => y >= 19 && x >= 17, "L");
  body.recolor((x, y) => y >= 22 && x >= 18, "l");
  body.recolor((x, y) => y >= 20 && y <= 21 && x >= 19 && x <= 33 && (x - 19) % 5 === 0, "l");
  body.recolor((x, y) => y <= 11 && x >= 17 && x <= 30 && (x + y) % 2 === 0, "H");
  ink.blit(body);

  // Tail.
  ink.poly(tail.upper, "B");
  ink.poly(tail.lower, "B");
  ink.rect(7, 14, 5, 5, "b");
  ink.recolor((x, y) => (y === 6 || y === 4 || y === 7) && x <= 6 && ink.get(x, y) === PAL.B, "H");

  // Dorsal fin.
  ink.poly([[17, 10], [19, 6], [22, 9]], "b");
  ink.set(19, 7, "H");

  // Pectoral fins.
  const fins = pose.fins || "normal";
  if (fins === "normal") {
    ink.poly([[23, 19], [28, 21], [27, 24], [24, 24], [22, 21]], "b");
    ink.line(24, 20, 26, 21, "H");
  } else if (fins === "back") {
    ink.poly([[22, 19], [26, 21], [24, 24], [21, 23], [20, 21]], "b");
    ink.line(22, 20, 24, 21, "H");
  } else if (fins === "ups") {
    ink.poly([[17, 11], [13, 8], [10, 4], [12, 3], [15, 6], [19, 9]], "b");
    ink.line(11, 5, 13, 6, "H");
    ink.poly([[30, 10], [33, 5], [36, 4], [36, 7], [33, 11]], "b");
    ink.line(34, 6, 35, 6, "H");
  } else if (fins === "point") {
    ink.poly([[28, 19], [35, 19], [41, 20], [42, 21], [41, 22], [34, 22], [28, 22]], "b");
    ink.line(30, 19, 39, 20, "H");
  } else if (fins === "hold") {
    ink.poly([[23, 19], [28, 21], [27, 24], [24, 24], [22, 21]], "b");
    ink.poly([[27, 21], [33, 21], [33, 23], [27, 23]], "b");
    ink.line(24, 20, 26, 21, "H");
  } else if (fins === "waveLeft") {
    ink.poly([[17, 11], [13, 8], [10, 4], [12, 3], [15, 6], [19, 9]], "b");
    ink.line(11, 5, 13, 6, "H");
  }

  // Accessories built into the silhouette (outlined).
  if (pose.detective) {
    // Deerstalker hat.
    ink.poly([[24, 9], [25, 6], [28, 3], [33, 3], [37, 6], [38, 9], [36, 10], [33, 9], [31, 8], [27, 8], [25, 10]], "D");
    ink.set(27, 5, "V");
    ink.set(29, 6, "V");
    ink.set(31, 7, "V");
    ink.set(34, 6, "V");
    ink.set(35, 8, "V");
    ink.rect(26, 8, 10, 1, "V");
    ink.set(31, 4, "R");
    // Arm holding magnifier.
    ink.poly([[28, 18], [33, 18], [35, 20], [32, 22], [27, 21]], "b");
    ink.line(29, 19, 32, 19, "H");
    // Magnifier ring + glass + handle.
    ink.ring(38.5, 11.5, 2.7, 4.6, "G");
    ink.ring(38.5, 11.5, 0, 2.7, "M");
    ink.line(36, 15, 33, 18, "G", 2);
    ink.set(36, 15, "g");
    ink.set(35, 16, "g");
  }
  if (pose.headphones) {
    const band = [[24, 10], [24, 8], [25, 6], [27, 4], [29, 4], [31, 5], [33, 7], [35, 9], [36, 11]];
    for (const [x, y] of band) {
      ink.set(x, y, "D");
      ink.set(x, y + 1, "D");
    }
    ink.rect(32, 10, 5, 7, "D");
    ink.rect(33, 11, 1, 5, "G");
    ink.rect(35, 12, 1, 3, "R");
    ink.set(32, 10, "V");
    ink.set(36, 10, "V");
  }
  if (pose.crown) {
    ink.poly([[24, 8], [23, 3], [27, 6], [29, 2], [31, 6], [35, 3], [34, 8]], "G");
    ink.rect(24, 7, 11, 2, "G");
    ink.rect(24, 9, 11, 1, "g");
    ink.set(26, 8, "R");
    ink.set(29, 8, "C");
    ink.set(32, 8, "E");
  }
  if (pose.trophy) {
    // Bowl, handles, stem and base.
    ink.poly([[35, 18], [41, 18], [40, 23], [39, 24], [39, 27], [37, 27], [37, 24], [36, 23]], "G");
    ink.rect(33, 18, 2, 1, "G");
    ink.rect(33, 19, 1, 3, "g");
    ink.rect(42, 18, 2, 1, "G");
    ink.rect(43, 19, 1, 3, "G");
    ink.rect(35, 27, 7, 2, "G");
    ink.line(39, 22, 39, 24, "g");
    ink.set(37, 19, "W");
    ink.set(38, 20, "C");
  }

  // Outline the silhouette.
  p.blit(ink);
  p.outline("O", true);

  // Face.
  const eye = pose.eye || "open";
  if (eye === "open") {
    p.rect(29, 12, 2, 1, "W");
    p.rect(28, 13, 4, 2, "W");
    p.rect(29, 15, 2, 1, "W");
    p.rect(29, 13, 2, 2, "K");
  } else {
    // Happy closed eye (^).
    p.set(28, 15, "K");
    p.set(29, 14, "K");
    p.set(30, 14, "K");
    p.set(31, 15, "K");
    p.set(29, 15, "K");
    p.set(30, 15, "K");
  }
  p.set(32, 17, "P");
  p.set(33, 17, "P");
  const mouth = pose.mouth || "smile";
  if (mouth === "smile") {
    p.set(33, 18, "K");
    p.set(34, 19, "K");
    p.set(35, 18, "K");
    p.set(34, 18, "P");
  } else {
    p.set(34, 17, "K");
    p.rect(33, 18, 3, 2, "K");
    p.set(34, 19, "R");
    p.set(34, 18, "W");
  }

  // Spout (after outline so it stays bright).
  for (const [x, y, k] of SPOUT[pose.spout || "none"]) p.set(x, y, k);

  // Tears of joy.
  if (pose.tears) {
    const drops = [
      [28, 16, "C"], [27, 17, "c"], [27, 18, "C"], [26, 19, "c"], [26, 20, "W"],
      [30, 16, "C"], [31, 17, "c"], [30, 18, "C"], [31, 19, "c"], [30, 20, "W"],
    ];
    for (const [x, y, k] of drops) p.set(x, y, k);
  }

  // Sparkles / glints / notes / bubbles.
  if (pose.sparkle) {
    plus(p, 6, 5, "G");
    plus(p, 39, 3, "W", "G");
    plus(p, 5, 24, "C");
  }
  if (pose.glint) {
    p.set(37, 10, "W");
    p.set(40, 11, "W");
    p.set(39, 9, "W");
    plus(p, 40, 3, "W", "G");
  }
  if (pose.note === 0) {
    p.rect(40, 3, 2, 6, "C");
    p.rect(42, 3, 1, 3, "C");
    p.rect(37, 8, 3, 2, "C");
    p.set(36, 9, "C");
    plus(p, 33, 2, "G");
  } else if (pose.note === 1) {
    p.rect(4, 4, 2, 6, "G");
    p.rect(6, 4, 1, 3, "G");
    p.rect(1, 9, 3, 2, "G");
    p.set(0, 10, "G");
    plus(p, 37, 4, "C");
  }
  if (pose.bubbles) {
    p.rect(10, 27, 2, 2, "c");
    p.rect(6, 25, 1, 1, "C");
    p.rect(14, 25, 1, 1, "C");
  }
  if (pose.speed !== undefined) {
    const lineAt = (x0, x1, y, k) => {
      for (let x = x0; x <= x1; x++) if (!p.get(x, y)) p.set(x, y, k);
    };
    if (pose.speed === 0) {
      lineAt(1, 4, 11, "C");
      lineAt(0, 3, 20, "C");
      lineAt(2, 4, 24, "H");
      lineAt(0, 2, 6, "H");
    } else {
      lineAt(2, 4, 8, "H");
      lineAt(0, 4, 15, "C");
      lineAt(1, 4, 22, "C");
      lineAt(0, 2, 26, "H");
    }
  }
  return p;
}

const WHALE_POSES = {
  "idle-0": { tail: "normal", eye: "open", mouth: "smile", spout: "small", fins: "normal" },
  "idle-1": { tail: "up", eye: "open", mouth: "smile", spout: "normal", fins: "normal" },
  "dash-0": { tail: "up", eye: "open", mouth: "open", spout: "small", fins: "back", speed: 0 },
  "dash-1": { tail: "down", eye: "open", mouth: "open", spout: "small", fins: "back", speed: 1 },
  "jump-0": { tail: "down", eye: "open", mouth: "open", spout: "big", fins: "normal", bubbles: true },
  "jump-1": { tail: "up", eye: "closed", mouth: "open", spout: "big", fins: "ups", bubbles: true },
  "point-0": { tail: "normal", eye: "open", mouth: "smile", spout: "small", fins: "point" },
  "point-1": { tail: "up", eye: "open", mouth: "smile", spout: "normal", fins: "point" },
  "cheer-0": { tail: "normal", eye: "closed", mouth: "open", spout: "big", fins: "ups", sparkle: true },
  "cheer-1": { tail: "up", eye: "closed", mouth: "open", spout: "big", fins: "ups", sparkle: true },
  "dance-0": { tail: "up", eye: "open", mouth: "open", spout: "small", fins: "ups", note: 0 },
  "dance-1": { tail: "down", eye: "closed", mouth: "open", spout: "normal", fins: "normal", note: 1 },
  "headphones-0": { tail: "normal", eye: "open", mouth: "open", spout: "small", fins: "normal", headphones: true, note: 0 },
  "headphones-1": { tail: "up", eye: "closed", mouth: "open", spout: "normal", fins: "normal", headphones: true, note: 1 },
  "detective-0": { tail: "normal", eye: "open", mouth: "smile", spout: "none", fins: "hold", detective: true },
  "detective-1": { tail: "up", eye: "open", mouth: "smile", spout: "none", fins: "hold", detective: true, glint: true },
  "trophy-0": { tail: "up", eye: "closed", mouth: "open", spout: "big", fins: "hold", crown: true, trophy: true, sparkle: true },
  "tears-0": { tail: "normal", eye: "closed", mouth: "open", spout: "big", fins: "ups", tears: true },
  "tears-1": { tail: "up", eye: "closed", mouth: "open", spout: "big", fins: "ups", tears: true },
  "wave-0": { tail: "normal", eye: "open", mouth: "smile", spout: "small", fins: "waveLeft" },
  "wave-1": { tail: "up", eye: "open", mouth: "smile", spout: "normal", fins: "waveLeft" },
};

let whaleCount = 0;
for (const [name, pose] of Object.entries(WHALE_POSES)) {
  writeFileSync(path.join(outDir, `whale-${name}.svg`), drawWhale(pose).toSvg(), "utf8");
  whaleCount++;
}

// ---------------------------------------------------------------------------
// Pixel icons (procedural, 1 px outline)
// ---------------------------------------------------------------------------
function iconHeart(filled = true) {
  const p = new Pix(13, 12);
  p.ellipse(4.0, 4.2, 3.1, 3.0, filled ? "R" : "D");
  p.ellipse(9.0, 4.2, 3.1, 3.0, filled ? "R" : "D");
  p.poly([[0.6, 5.4], [12.4, 5.4], [6.5, 11.6]], filled ? "R" : "D");
  if (filled) {
    p.recolor((x, y) => y >= 8 && p.get(x, y) === PAL.R, "r");
    p.recolor((x, y) => x >= 8 && y <= 6 && p.get(x, y) === PAL.R, "r");
    p.set(3, 2, "W");
    p.set(4, 2, "W");
    p.set(3, 3, "W");
    p.set(4, 3, "P");
    p.set(2, 4, "P");
  }
  p.outline("O");
  return p;
}

function iconCoin() {
  const p = new Pix(13, 13);
  p.ellipse(6.5, 6.5, 5.6, 5.6, "G");
  p.recolor((x, y) => y >= 8 && Math.abs(x - 6.5) < 4.5 && p.get(x, y) === PAL.G, "g");
  p.ring(6.5, 6.5, 4.4, 5.0, "g");
  // S mark.
  const s = ["WWWW", "W...", "WWWW", "...W", "WWWW"];
  for (let y = 0; y < s.length; y++) for (let x = 0; x < 4; x++) if (s[y][x] === "W") p.set(4 + x, 4 + y, "W");
  p.outline("O");
  return p;
}

function iconStar() {
  const p = new Pix(13, 13);
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 6.1 : 2.7;
    pts.push([6.5 + Math.cos(a) * r, 6.7 + Math.sin(a) * r]);
  }
  p.poly(pts, "G");
  p.set(5, 4, "W");
  p.set(6, 4, "W");
  p.recolor((x, y) => y >= 8 && p.get(x, y) === PAL.G, "g");
  p.outline("O");
  return p;
}

function iconLock(open = false) {
  const p = new Pix(15, 17);
  // Shackle.
  p.ring(7.5, 6.5, 3.0, 4.6, "O");
  p.ring(7.5, 6.5, 3.5, 4.2, "C");
  // Clear the lower arc of shackle where body sits.
  for (let x = 2; x <= 13; x++) for (let y = 8; y <= 9; y++) p.clear(x, y);
  if (open) {
    // Lift the right leg.
    for (let x = 10; x <= 12; x++) for (let y = 5; y <= 9; y++) p.clear(x, y);
    p.rect(10, 4, 3, 4, "O");
    p.rect(11, 4, 1, 4, "C");
    // Remove left leg bottom connector to show open gap.
    for (let x = 3; x <= 5; x++) for (let y = 8; y <= 9; y++) p.clear(x, y);
    p.rect(3, 6, 3, 2, "O");
    p.rect(4, 6, 1, 2, "C");
  }
  // Body.
  p.rect(2, 8, 11, 8, "G");
  p.recolor((x, y) => y >= 13 && p.get(x, y) === PAL.G, "g");
  p.rect(2, 8, 11, 1, "N");
  // Keyhole.
  p.rect(6, 10, 3, 2, "O");
  p.rect(7, 12, 1, 2, "O");
  p.set(4, 9, "W");
  p.outline("O");
  return p;
}

function iconCrown() {
  const p = new Pix(17, 13);
  p.poly([[1, 10], [0, 3], [5, 7], [8, 1], [12, 7], [16, 3], [15, 10]], "G");
  p.rect(1, 9, 15, 3, "G");
  p.rect(1, 11, 15, 1, "g");
  p.set(4, 9, "R");
  p.set(8, 9, "C");
  p.set(12, 9, "E");
  p.set(8, 4, "W");
  p.outline("O");
  return p;
}

function iconTrophy() {
  const p = new Pix(17, 18);
  p.poly([[3, 2], [14, 2], [12, 9], [10, 11], [10, 14], [7, 14], [7, 11], [5, 9]], "G");
  p.rect(1, 3, 2, 4, "G");
  p.rect(0, 5, 1, 2, "g");
  p.rect(14, 3, 2, 4, "G");
  p.rect(16, 5, 1, 2, "g");
  p.rect(6, 14, 5, 2, "G");
  p.rect(4, 16, 9, 2, "g");
  p.set(5, 3, "W");
  p.set(6, 3, "W");
  p.set(8, 5, "C");
  p.set(8, 6, "C");
  p.outline("O");
  return p;
}

function iconPhone() {
  const p = new Pix(15, 17);
  p.rect(3, 1, 9, 15, "D");
  p.rect(4, 3, 7, 10, "C");
  p.rect(5, 4, 5, 3, "c");
  p.rect(6, 14, 3, 1, "G");
  p.set(8, 2, "O");
  p.set(3, 1, "O");
  p.outline("O");
  return p;
}

function iconCamera() {
  const p = new Pix(19, 15);
  p.rect(1, 4, 17, 10, "D");
  p.rect(2, 5, 15, 8, "R");
  p.rect(5, 2, 6, 2, "D");
  p.rect(12, 3, 4, 2, "G");
  p.ellipse(9.5, 9.5, 3.6, 3.6, "O");
  p.ellipse(9.5, 9.5, 2.8, 2.8, "C");
  p.ellipse(9.5, 9.5, 1.3, 1.3, "O");
  p.set(8, 8, "W");
  p.set(4, 6, "G");
  p.outline("O");
  return p;
}

function iconTv() {
  const p = new Pix(19, 17);
  p.line(6, 4, 2, 0, "O", 2);
  p.line(12, 4, 16, 0, "O", 2);
  p.rect(1, 4, 17, 11, "D");
  p.rect(3, 6, 11, 7, "C");
  p.rect(4, 7, 5, 2, "c");
  p.rect(15, 6, 2, 2, "E");
  p.rect(15, 10, 2, 2, "R");
  p.rect(6, 15, 7, 2, "O");
  p.outline("O");
  return p;
}

function iconHouse() {
  const p = new Pix(16, 15);
  p.poly([[8, 1], [15, 7], [13, 7], [13, 14], [3, 14], [3, 7], [1, 7]], "R");
  p.rect(3, 7, 10, 7, "N");
  p.rect(10, 5, 3, 3, "G");
  p.rect(6, 9, 4, 5, "T");
  p.set(9, 12, "G");
  p.rect(4, 8, 2, 2, "C");
  p.outline("O");
  return p;
}

function iconCartridge() {
  const p = new Pix(19, 19);
  p.rect(2, 2, 15, 16, "D");
  p.rect(3, 3, 13, 14, "V");
  p.rect(4, 4, 11, 6, "N");
  p.rect(5, 5, 9, 4, "G");
  p.rect(6, 6, 3, 2, "R");
  p.rect(10, 6, 3, 2, "C");
  p.rect(4, 12, 11, 4, "v");
  p.line(6, 12, 6, 15, "D");
  p.line(9, 12, 9, 15, "D");
  p.line(12, 12, 12, 15, "D");
  p.set(3, 2, "O");
  p.outline("O");
  return p;
}

function iconCheck() {
  const p = new Pix(15, 12);
  p.line(1, 6, 5, 10, "E", 2);
  p.line(5, 10, 13, 1, "E", 2);
  p.line(2, 4, 5, 7, "W");
  p.outline("O");
  return p;
}

function iconMagnifier() {
  const p = new Pix(17, 17);
  p.ring(7.0, 7.0, 2.8, 4.6, "G");
  p.ring(7.0, 7.0, 0, 2.8, "M");
  p.line(9, 10, 15, 16, "G", 2);
  p.line(9, 11, 13, 15, "g");
  p.set(5, 5, "W");
  p.set(6, 5, "W");
  p.set(5, 6, "c");
  p.outline("O");
  return p;
}

function iconNote() {
  const p = new Pix(13, 15);
  p.rect(8, 1, 2, 9, "C");
  p.rect(10, 1, 3, 2, "C");
  p.rect(10, 3, 2, 2, "C");
  p.ellipse(5.5, 11.0, 3.2, 2.4, "C");
  p.set(4, 10, "W");
  p.outline("O");
  return p;
}

function iconBubble() {
  const p = new Pix(15, 13);
  p.rect(1, 1, 13, 8, "C");
  p.poly([[3, 9], [7, 9], [3, 12]], "C");
  p.rect(2, 2, 11, 6, "c");
  p.rect(4, 4, 2, 2, "B");
  p.rect(7, 4, 2, 2, "B");
  p.rect(10, 4, 2, 2, "B");
  p.outline("O");
  return p;
}

function iconFlag() {
  const p = new Pix(13, 16);
  p.rect(2, 1, 2, 14, "N");
  p.poly([[4, 1], [12, 4], [4, 8]], "G");
  p.set(5, 2, "W");
  p.set(6, 3, "g");
  p.set(4, 12, "R");
  p.outline("O");
  return p;
}

function iconBadgeS() {
  const p = new Pix(24, 24);
  // Pixel-circle badge with dark outline, blue body, highlight and white S.
  p.ellipse(12, 12, 10.4, 10.4, "B");
  p.recolor((x, y) => y >= 16 && p.get(x, y) === PAL.B, "b");
  p.recolor((x, y) => y <= 8 && x >= 7 && x <= 16 && (x + y) % 2 === 0 && p.get(x, y) === PAL.B, "H");
  p.recolor((x, y) => x >= 16 && y <= 14 && (x + y) % 3 === 0 && p.get(x, y) === PAL.B, "C");
  const s = [".WWWWW.", "WWWWWWW", "WW.....", "WWWWW..", ".WWWWW.", ".....WW", "WWWWWWW", ".WWWWW."];
  for (let y = 0; y < s.length; y++) {
    for (let x = 0; x < 7; x++) {
      if (s[y][x] === "W") {
        p.set(8 + x, 8 + y, "W");
        p.set(8 + x + 1, 8 + y + 1, "D");
      }
    }
  }
  // Re-draw S on top of its hard shadow.
  for (let y = 0; y < s.length; y++) {
    for (let x = 0; x < 7; x++) if (s[y][x] === "W") p.set(8 + x, 8 + y, "W");
  }
  p.set(5, 6, "W");
  p.set(6, 5, "c");
  p.outline("O");
  return p;
}

function iconShield() {
  const p = new Pix(15, 17);
  p.poly([[7.5, 1], [13, 3], [13, 9], [11, 13], [7.5, 16], [4, 13], [2, 9], [2, 3]], "E");
  p.poly([[7.5, 3], [11, 4], [11, 9], [9.5, 12], [7.5, 14], [5.5, 12], [4, 9], [4, 4]], "C");
  p.line(5, 8, 7, 10, "W", 2);
  p.line(7, 10, 11, 5, "W", 2);
  p.outline("O");
  return p;
}

function iconFirework() {
  const p = new Pix(21, 21);
  const cx = 10.5;
  const cy = 10.5;
  const colors = ["G", "R", "C", "E", "V", "T", "W", "G"];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    for (let r = 4; r <= 9; r += 1) {
      if (r === 7) continue;
      const x = Math.round(cx + Math.cos(a) * r);
      const y = Math.round(cy + Math.sin(a) * r);
      p.set(x, y, colors[i]);
    }
  }
  plus(p, 10, 10, "W", "G");
  return p;
}

function iconCloud() {
  const p = new Pix(22, 12);
  p.ellipse(7, 7, 5, 3.6, "W");
  p.ellipse(12, 5.5, 5.5, 4.4, "W");
  p.ellipse(17, 7.5, 4, 3.2, "W");
  p.recolor((x, y) => y >= 9 && p.get(x, y) === PAL.W, "c");
  p.outline("O");
  return p;
}

const ICONS = {
  "icon-heart": iconHeart(true),
  "icon-heart-empty": iconHeart(false),
  "icon-coin": iconCoin(),
  "icon-star": iconStar(),
  "icon-lock": iconLock(false),
  "icon-unlock": iconLock(true),
  "icon-crown": iconCrown(),
  "icon-trophy": iconTrophy(),
  "icon-phone": iconPhone(),
  "icon-camera": iconCamera(),
  "icon-tv": iconTv(),
  "icon-house": iconHouse(),
  "icon-cartridge": iconCartridge(),
  "icon-check": iconCheck(),
  "icon-magnifier": iconMagnifier(),
  "icon-note": iconNote(),
  "icon-bubble": iconBubble(),
  "icon-flag": iconFlag(),
  "icon-badge-s": iconBadgeS(),
  "icon-shield": iconShield(),
  "icon-firework": iconFirework(),
  "icon-cloud": iconCloud(),
};
let iconCount = 0;
for (const [name, pix] of Object.entries(ICONS)) {
  writeFileSync(path.join(outDir, `${name}.svg`), pix.toSvg(), "utf8");
  iconCount++;
}

console.log(`sprites: ${whaleCount} whale frames + ${iconCount} icons -> ${outDir}`);
