// Original 16-bit pixel art generator for the SilverChat celebration film.
// Builds crisp SVG sprites on a low-resolution grid and rasterizes avatars to PNG.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "../../tests/lib/browser.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const artDir = path.resolve(here, "../assets/art");
await mkdir(artDir, { recursive: true });

class Grid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.cells = new Array(w * h).fill(null);
  }
  set(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.cells[y * this.w + x] = c;
  }
  rect(x, y, w, h, c) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
  }
  ring(cx, cy, r, c) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d >= r - 1) this.set(x, y, c);
      }
    }
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  mirrorX(_c) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < Math.floor(this.w / 2); x++) {
        const v = this.cells[y * this.w + (this.w - 1 - x)];
        if (v && !this.cells[y * this.w + x]) this.cells[y * this.w + x] = v;
      }
    }
  }
  svg() {
    const rects = [];
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.cells[y * this.w + x];
        if (!c) {
          x++;
          continue;
        }
        let run = 1;
        while (x + run < this.w && this.cells[y * this.w + x + run] === c) run++;
        rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${c}"/>`);
        x += run;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" width="${this.w * 16}" height="${this.h * 16}" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  }
}

// ---- Capitalist pig avatar (ex-jefe) ----
function makePig() {
  const g = new Grid(32, 32);
  const K = "#231229",
    P = "#f28bb2",
    L = "#ffc4dc",
    D = "#c85a86",
    B = "#17101f",
    G = "#ffd34e",
    O = "#e09a18",
    W = "#fff8fc",
    R = "#e63950",
    _T = "#7b2d5c";
  // backdrop
  g.rect(0, 0, 32, 32, "#2a1745");
  for (let i = 0; i < 32; i += 4) g.rect(0, i, 32, 2, "#321b52");
  g.ellipse(16, 19, 14, 12, "#3d2266");
  // shoulders / suit
  g.ellipse(16, 33, 13, 9, "#1c2238");
  g.rect(10, 27, 12, 5, "#1c2238");
  g.rect(15, 28, 2, 4, W);
  g.rect(14, 28, 1, 3, R);
  g.rect(17, 28, 1, 3, R);
  // ears
  g.ellipse(7, 12, 4, 5, K);
  g.ellipse(25, 12, 4, 5, K);
  g.ellipse(7, 12, 3, 4, P);
  g.ellipse(25, 12, 3, 4, P);
  g.ellipse(7, 12, 1.5, 2.5, D);
  g.ellipse(25, 12, 1.5, 2.5, D);
  // head
  g.ellipse(16, 17, 10.5, 10, K);
  g.ellipse(16, 17, 9.5, 9, P);
  g.ellipse(16, 13.5, 7, 4, L);
  // top hat
  g.rect(9, 2, 14, 9, K);
  g.rect(10, 3, 12, 7, B);
  g.rect(10, 8, 12, 2, G);
  g.rect(10, 9, 12, 1, O);
  g.rect(6, 10, 20, 2, K);
  g.rect(7, 10, 18, 1, "#3a2a45");
  g.rect(12, 4, 2, 4, "#3a2a45");
  // eyes
  g.rect(10, 15, 3, 3, W);
  g.rect(12, 16, 1, 2, K);
  g.rect(19, 15, 3, 3, W);
  g.rect(20, 16, 1, 2, K);
  // monocle
  g.ring(20.5, 16.5, 4, G);
  g.ring(20.5, 16.5, 2, "#9be7ff");
  g.line(23, 19, 26, 24, G);
  // snout
  g.ellipse(16, 21.5, 5, 4, K);
  g.ellipse(16, 21.5, 4.2, 3.3, L);
  g.rect(14, 21, 1, 2, D);
  g.rect(17, 21, 1, 2, D);
  // smug mouth + gold tooth
  g.rect(12, 25, 8, 1, K);
  g.rect(18, 25, 2, 2, G);
  // gold chain
  for (let i = 0; i < 9; i++) g.rect(7 + i * 2, 27 + (i % 2), 2, 2, G);
  g.rect(14, 29, 4, 3, G);
  g.rect(15, 30, 2, 1, O);
  // coin with dollar
  g.ring(6, 26, 4, O);
  g.ring(6, 26, 3, G);
  g.rect(5, 24, 2, 1, O);
  g.rect(6, 24, 1, 5, O);
  g.rect(5, 26, 2, 1, O);
  // sparkles
  g.rect(27, 5, 1, 3, G);
  g.rect(26, 6, 3, 1, G);
  g.rect(3, 6, 1, 2, "#ff7bd5");
  g.rect(2, 7, 3, 1, "#ff7bd5");
  return g;
}

// ---- Corina pixel avatar ----
function makeCorina() {
  const g = new Grid(32, 32);
  const K = "#2b1a2e",
    SK = "#f2b58f",
    SL = "#ffd6b8",
    SD = "#c98763",
    H = "#4a2a2a",
    HL = "#6b3d33",
    T = "#27c2b4",
    TL = "#7ff0e2",
    TD = "#128a85",
    W = "#fff8f0",
    R = "#e86a7a";
  // warm sunset backdrop
  g.rect(0, 0, 32, 32, "#3a2b6b");
  g.rect(0, 0, 32, 12, "#5b3b8c");
  g.ellipse(16, 32, 18, 16, "#ff8c6b");
  g.ellipse(16, 34, 15, 14, "#ffbe7a");
  g.rect(0, 0, 2, 32, "#2b1a55");
  g.rect(30, 0, 2, 32, "#2b1a55");
  // shoulders + teal scarf
  g.ellipse(16, 34, 12, 9, K);
  g.ellipse(16, 34, 11, 8, T);
  g.rect(9, 27, 14, 5, T);
  g.rect(12, 28, 8, 2, TL);
  g.rect(18, 29, 2, 4, TD);
  // hair back
  g.ellipse(16, 16, 11, 12, K);
  g.ellipse(16, 16, 10, 11, H);
  // neck
  g.rect(13, 22, 6, 6, SD);
  g.rect(14, 22, 4, 5, SK);
  // face
  g.ellipse(16, 16, 7.5, 8.5, K);
  g.ellipse(16, 16, 6.7, 7.7, SK);
  g.ellipse(14, 14, 3.5, 4, SL);
  // hair fringe
  g.ellipse(12, 9, 6, 4, H);
  g.ellipse(21, 9, 5, 4, H);
  g.rect(8, 9, 4, 7, H);
  g.rect(21, 9, 4, 8, H);
  g.rect(11, 8, 4, 2, HL);
  g.rect(18, 8, 5, 2, HL);
  // eyes
  g.rect(11, 15, 3, 3, W);
  g.rect(12, 16, 1, 2, K);
  g.rect(18, 15, 3, 3, W);
  g.rect(19, 16, 1, 2, K);
  g.rect(10, 14, 4, 1, K);
  g.rect(18, 14, 4, 1, K);
  // blush + smile
  g.rect(9, 19, 2, 1, R);
  g.rect(21, 19, 2, 1, R);
  g.rect(14, 20, 4, 1, "#9c3d4f");
  g.rect(15, 21, 2, 1, "#9c3d4f");
  // earrings + scarf knot
  g.rect(7, 18, 1, 2, GOLD);
  g.rect(24, 18, 1, 2, GOLD);
  g.ellipse(22, 28, 3, 2, TL);
  // sparkle
  g.rect(26, 5, 1, 3, W);
  g.rect(25, 6, 3, 1, W);
  return g;
}
const GOLD = "#ffd34e";

// ---- Blue pixel whale (ballenita azul) ----
function makeWhale() {
  const g = new Grid(36, 22);
  const K = "#0c2a4d",
    B = "#2f8cff",
    L = "#6fc3ff",
    D = "#1b5fd0",
    W = "#f4fbff",
    P = "#ff8fb8",
    E = "#10233f";
  // body
  g.ellipse(17, 12, 13, 8, K);
  g.ellipse(17, 12, 12, 7, B);
  g.ellipse(15, 9, 9, 4, L);
  g.ellipse(16, 15, 9, 3.5, W);
  // tail
  g.ellipse(31, 9, 4, 4, K);
  g.ellipse(31, 9, 3, 3, D);
  g.ellipse(34, 6, 2.5, 3, K);
  g.ellipse(34, 6, 1.8, 2.2, B);
  g.ellipse(34, 13, 2.5, 3, K);
  g.ellipse(34, 13, 1.8, 2.2, B);
  // belly grooves
  g.rect(10, 16, 12, 1, "#cfe8ff");
  g.rect(12, 18, 8, 1, "#cfe8ff");
  // eye
  g.ellipse(10, 11, 2.4, 2.8, W);
  g.ellipse(9.5, 11.5, 1.2, 1.6, E);
  g.rect(8, 10, 1, 1, W);
  // cheek + smile
  g.rect(7, 14, 2, 1, P);
  g.rect(12, 14, 4, 1, K);
  // fin
  g.ellipse(20, 17, 3.5, 2, K);
  g.ellipse(20, 17, 2.7, 1.3, D);
  // spout
  g.rect(14, 2, 2, 2, L);
  g.rect(11, 1, 1, 2, L);
  g.rect(18, 1, 1, 2, L);
  g.rect(14, 0, 2, 1, W);
  return g;
}

// ---- Small pixel icons ----
function makeHeart() {
  const g = new Grid(16, 16);
  const K = "#3b0a24",
    R = "#ff4d7d",
    L = "#ff9ab6",
    W = "#ffe1ea";
  const map = [
    "................",
    "................",
    "...KKK...KKK....",
    "..KRRRK.KRRRK...",
    ".KRRRRRKRRRRRK..",
    ".KRLRRRRRRRRRK..",
    ".KRLRRRRRRRRRK..",
    ".KRRRRRRRRRRRK..",
    "..KRRRRRRRRRK...",
    "...KRRRRRRRK....",
    "....KRRRRRK.....",
    ".....KRRRK......",
    "......KRK.......",
    ".......K........",
    "................",
    "................",
  ];
  for (let y = 0; y < map.length; y++) {
    const row = map[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== ".") g.set(x, y, ch === "K" ? K : ch === "R" ? R : ch === "L" ? L : W);
    }
  }
  return g;
}
function makeCoin() {
  const g = new Grid(16, 16);
  const K = "#5a3600",
    O = "#e09a18",
    G = "#ffd34e",
    L = "#fff2a8";
  g.ellipse(8, 8, 6.8, 6.8, K);
  g.ellipse(8, 8, 6, 6, O);
  g.ellipse(8, 8, 5, 5, G);
  g.ellipse(6.5, 6.5, 2, 2, L);
  g.rect(7, 4, 2, 8, O);
  g.rect(5, 6, 6, 1, O);
  g.rect(5, 9, 6, 1, O);
  g.rect(7, 5, 1, 6, G);
  return g;
}
function makeStar() {
  const g = new Grid(16, 16);
  const K = "#3b2a00",
    Y = "#ffe45c",
    W = "#fffbd0";
  const rows = [
    ".......KK.......",
    "......KYYK......",
    "......KYYK......",
    ".....KYYYYK.....",
    "KKKKKKYYYYKKKKKK",
    "KYYYYYYYYYYYYYYK",
    ".KYYYYYYYYYYYYK.",
    "..KYYYYYYYYYYK..",
    "...KYYYYYYYYK...",
    "...KYYYYYYYYK...",
    "..KYYYYKKYYYYK..",
    "..KYYYK..KYYYK..",
    ".KYYK......KYYK.",
    ".KYK........KYK.",
    "..K..........K..",
    "................",
  ];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== ".") g.set(x, y, ch === "K" ? K : ch === "W" ? W : Y);
    }
  }
  g.rect(6, 5, 2, 3, W);
  return g;
}
function makeCloud() {
  const g = new Grid(24, 12);
  const K = "#8bb7d9",
    W = "#ffffff",
    L = "#dff1ff";
  g.ellipse(8, 7, 6, 4, K);
  g.ellipse(15, 6, 7, 5, K);
  g.ellipse(8, 7, 5, 3, W);
  g.ellipse(15, 6, 6, 4, W);
  g.ellipse(15, 8, 5, 2, L);
  g.rect(6, 10, 13, 1, K);
  g.rect(7, 9, 11, 1, W);
  return g;
}
function makeWhaleCrowd() {
  const g = new Grid(48, 20);
  const K = "#0c2a4d",
    B = "#2f8cff",
    L = "#6fc3ff",
    W = "#f4fbff",
    E = "#10233f";
  const whale = (ox, oy, s) => {
    g.ellipse(ox + 10 * s, oy + 9 * s, 8 * s, 5 * s, K);
    g.ellipse(ox + 10 * s, oy + 9 * s, 7 * s, 4 * s, B);
    g.ellipse(ox + 9 * s, oy + 7 * s, 5 * s, 2.5 * s, L);
    g.ellipse(ox + 10 * s, oy + 11 * s, 5 * s, 2 * s, W);
    g.ellipse(ox + 19 * s, oy + 6 * s, 2.5 * s, 2.5 * s, B);
    g.ellipse(ox + 21 * s, oy + 4 * s, 1.5 * s, 2 * s, B);
    g.ellipse(ox + 21 * s, oy + 9 * s, 1.5 * s, 2 * s, B);
    g.ellipse(ox + 6 * s, oy + 8 * s, 1.4 * s, 1.8 * s, W);
    g.ellipse(ox + 5.5 * s, oy + 8.5 * s, 0.8 * s, 1 * s, E);
  };
  whale(2, 4, 1.5);
  whale(20, 1, 1.1);
  whale(28, 8, 1.3);
  whale(1, 12, 1.1);
  whale(13, 11, 1.0);
  g.rect(23, 0, 1, 3, L);
  g.rect(25, 0, 1, 2, L);
  return g;
}

// ---- Prop sprites for the whale chatbox ----
function propLoupe() {
  const g = new Grid(24, 24);
  const K = "#0c2a4d",
    G = "#ffd34e",
    L = "#9be7ff",
    W = "#ffffff",
    B = "#2f8cff";
  g.ellipse(10, 10, 8, 8, K);
  g.ellipse(10, 10, 7, 7, G);
  g.ellipse(10, 10, 5.2, 5.2, L);
  g.ellipse(8, 8, 2, 2, W);
  g.ellipse(12, 12, 1.5, 1.5, B);
  g.line(15, 15, 21, 21, K);
  g.line(15, 16, 20, 21, "#b06a2c");
  g.line(16, 15, 21, 20, "#b06a2c");
  g.rect(2, 3, 1, 3, W);
  g.rect(1, 4, 3, 1, W);
  g.rect(20, 2, 1, 2, W);
  g.rect(19, 2, 3, 1, W);
  return g;
}
function propKeyboard() {
  const g = new Grid(24, 24);
  const K = "#161226",
    D = "#3a3357",
    _L = "#8f86c9",
    G = "#ffd34e",
    W = "#f4f1ff",
    P = "#ff7bd5";
  g.rect(1, 6, 22, 13, K);
  g.rect(2, 7, 20, 11, D);
  const keys = ["W", "L", "G", "W", "P"];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      if (row === 2 && col > 1 && col < 4) continue;
      g.rect(3 + col * 3 + (row % 2), 8 + row * 3, 2, 2, keys[(row * 6 + col) % keys.length]);
    }
  }
  g.rect(8, 17, 8, 1, W);
  g.rect(19, 2, 1, 3, P);
  g.rect(18, 3, 3, 1, P);
  g.rect(4, 2, 1, 2, G);
  g.rect(3, 3, 3, 1, G);
  return g;
}
function propBackpack() {
  const g = new Grid(24, 24);
  const K = "#2a1730",
    O = "#e07a2f",
    L = "#ffb45c",
    D = "#a84e1b",
    B = "#2f8cff",
    G = "#ffd34e",
    W = "#fff2a8";
  g.ellipse(12, 13, 9.5, 10, K);
  g.ellipse(12, 13, 8.5, 9, O);
  g.ellipse(10, 11, 5, 5, L);
  g.rect(4, 15, 16, 5, D);
  g.rect(6, 16, 12, 2, L);
  g.rect(9, 16, 3, 3, G);
  g.rect(10, 17, 1, 1, K);
  g.ellipse(12, 6, 5, 2.5, K);
  g.ellipse(12, 6, 4, 1.6, L);
  g.rect(7, 9, 10, 2, D);
  g.rect(12, 2, 2, 2, B);
  g.rect(6, 6, 1, 6, D);
  g.rect(17, 6, 1, 6, D);
  g.rect(19, 3, 1, 3, W);
  g.rect(18, 4, 3, 1, W);
  return g;
}
function propBook() {
  const g = new Grid(24, 24);
  const K = "#2a1730",
    R = "#e63950",
    RL = "#ff7a8a",
    P = "#f7ead0",
    PL = "#fff8e8",
    S = "#c9b992",
    G = "#ffd34e",
    B = "#2f8cff";
  // cape behind
  g.ellipse(12, 14, 10, 9, K);
  g.ellipse(12, 14, 9, 8, R);
  g.ellipse(9, 12, 4, 5, RL);
  // open book
  g.rect(3, 9, 18, 11, K);
  g.rect(4, 10, 8, 9, PL);
  g.rect(12, 10, 8, 9, P);
  g.rect(11, 10, 2, 9, S);
  g.rect(5, 12, 6, 1, S);
  g.rect(5, 14, 5, 1, S);
  g.rect(5, 16, 6, 1, S);
  g.rect(13, 12, 5, 1, S);
  g.rect(13, 14, 6, 1, S);
  g.rect(13, 16, 4, 1, S);
  g.rect(15, 8, 2, 9, R);
  g.rect(15, 8, 2, 1, G);
  g.rect(15, 16, 2, 1, G);
  g.rect(2, 3, 1, 3, G);
  g.rect(1, 4, 3, 1, G);
  g.rect(20, 4, 1, 2, B);
  g.rect(19, 5, 3, 1, B);
  return g;
}
function propPhone() {
  const g = new Grid(24, 24);
  const K = "#101a33",
    D = "#33456e",
    L = "#8fb4ff",
    B = "#2f8cff",
    G = "#3ddc97",
    W = "#ffffff",
    R = "#ff4d7d";
  // headband (upper arc)
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const d = Math.hypot(x + 0.5 - 12, y + 0.5 - 12);
      if (y <= 9 && d <= 10 && d >= 8.4) g.set(x, y, d <= 9.4 ? D : K);
    }
  }
  // ear cups
  g.rect(3, 10, 4, 8, K);
  g.rect(4, 11, 2, 6, B);
  g.rect(17, 10, 4, 8, K);
  g.rect(18, 11, 2, 6, B);
  g.rect(4, 12, 1, 2, L);
  g.rect(18, 12, 1, 2, L);
  // boombox / voice bubble in the middle
  g.ellipse(12, 15, 7, 6, K);
  g.ellipse(12, 15, 6, 5, B);
  g.ellipse(10.5, 13, 3.2, 2.2, L);
  g.rect(9, 14, 2, 2, K);
  g.rect(13, 14, 2, 2, K);
  g.rect(10, 17, 4, 1, W);
  g.rect(14, 17, 1, 1, G);
  // mic boom
  g.rect(20, 17, 1, 4, K);
  g.rect(21, 20, 2, 2, K);
  g.rect(21, 20, 1, 1, R);
  // sparkle
  g.rect(2, 2, 1, 2, W);
  g.rect(1, 3, 3, 1, W);
  return g;
}
function propCelebration() {
  const g = new Grid(24, 24);
  const K = "#2a1730",
    G = "#ffd34e",
    R = "#ff4d7d",
    B = "#2f8cff",
    C = "#3ddc97",
    P = "#b07bff",
    W = "#ffffff";
  // party popper cone
  for (let i = 0; i < 11; i++) {
    const w = Math.max(1, Math.round((i + 1) / 2.2));
    for (let j = 0; j < w; j++) g.set(4 + i - j, 20 - i + j, i % 3 === 0 ? G : i % 3 === 1 ? R : B);
  }
  g.line(4, 20, 14, 10, K);
  g.rect(3, 20, 3, 3, K);
  // confetti + streamers
  const bits = [
    [15, 8, W],
    [18, 5, R],
    [12, 4, B],
    [20, 10, C],
    [15, 3, P],
    [21, 4, G],
    [10, 8, C],
    [17, 12, W],
    [13, 10, G],
    [19, 13, P],
  ];
  for (const [x, y, c] of bits) {
    g.rect(x, y, 2, 2, c);
    g.rect(x - 1, y, 1, 1, K);
  }
  g.rect(7, 3, 1, 4, C);
  g.rect(8, 5, 1, 3, C);
  g.rect(20, 15, 2, 1, G);
  g.rect(4, 9, 2, 2, P);
  return g;
}
function propGamepad() {
  const g = new Grid(24, 24);
  const K = "#101a33",
    D = "#3a3357",
    L = "#8f86c9",
    W = "#f4f1ff",
    G = "#ffd34e",
    R = "#ff4d7d",
    B = "#2f8cff",
    C = "#3ddc97";
  g.ellipse(6.5, 14, 5.5, 5, K);
  g.ellipse(17.5, 14, 5.5, 5, K);
  g.rect(6, 8, 12, 9, K);
  g.ellipse(6.5, 14, 4.5, 4, D);
  g.ellipse(17.5, 14, 4.5, 4, D);
  g.rect(7, 9, 10, 7, D);
  g.rect(8, 10, 4, 1, L);
  // dpad
  g.rect(5, 12, 1, 5, W);
  g.rect(3, 14, 5, 1, W);
  // buttons
  g.rect(16, 11, 2, 2, G);
  g.rect(18, 13, 2, 2, R);
  g.rect(14, 13, 2, 2, B);
  g.rect(16, 15, 2, 2, C);
  g.rect(10, 13, 3, 1, L);
  g.rect(11, 12, 1, 3, L);
  return g;
}
function propStarBurst() {
  const g = new Grid(24, 24);
  const G = "#ffd34e",
    W = "#fffbd0",
    O = "#e09a18",
    P = "#ff7bd5";
  g.rect(11, 2, 2, 20, G);
  g.rect(2, 11, 20, 2, G);
  for (let i = 0; i < 8; i++)
    g.rect(
      11 + Math.round(Math.cos((i * Math.PI) / 4) * 7),
      11 + Math.round(Math.sin((i * Math.PI) / 4) * 7),
      2,
      2,
      O,
    );
  g.rect(11, 11, 2, 2, W);
  g.rect(6, 6, 2, 2, P);
  g.rect(16, 16, 2, 2, P);
  g.rect(16, 6, 2, 2, W);
  g.rect(6, 16, 2, 2, W);
  return g;
}
function makeWhaleDetective() {
  const g = new Grid(36, 26);
  const K = "#0c2a4d",
    B = "#2f8cff",
    L = "#6fc3ff",
    D = "#1b5fd0",
    W = "#f4fbff",
    P = "#ff8fb8",
    E = "#10233f",
    G = "#ffd34e",
    T = "#8a5a36";
  g.ellipse(16, 14, 12, 7, K);
  g.ellipse(16, 14, 11, 6, B);
  g.ellipse(14, 11, 8, 3.5, L);
  g.ellipse(15, 17, 8, 3, W);
  g.ellipse(29, 11, 4, 4, K);
  g.ellipse(29, 11, 3, 3, D);
  g.ellipse(32, 8, 2.2, 2.6, B);
  g.ellipse(32, 14, 2.2, 2.6, B);
  // detective cap
  g.ellipse(13, 6, 7, 3.5, K);
  g.ellipse(13, 6, 6, 2.6, T);
  g.rect(7, 8, 13, 2, K);
  g.rect(8, 8, 11, 1, "#a9713f");
  g.rect(13, 4, 2, 2, G);
  // eye
  g.ellipse(9, 13, 2, 2.4, W);
  g.ellipse(8.5, 13.5, 1, 1.3, E);
  // loupe in front
  g.ring(22, 15, 5, K);
  g.ring(22, 15, 3.8, G);
  g.ellipse(22, 15, 2.6, 2.6, "#9be7ff");
  g.line(25, 18, 29, 22, K);
  g.line(25, 19, 28, 22, "#b06a2c");
  g.rect(8, 17, 2, 1, P);
  // spout
  g.rect(13, 1, 2, 2, L);
  return g;
}

// ---- Pixel sky backdrops (day = light UI, night = dark UI) ----
function makeSky(night) {
  const W = 320,
    H = 180;
  const g = new Grid(W, H);
  const bands = night
    ? ["#0b1030", "#101742", "#18205a", "#262672", "#3d2a86", "#5b2f92", "#7a3596"]
    : ["#3d7fe0", "#4f93ec", "#63a8f3", "#7fbdf8", "#9fd0fb", "#c3e2fd", "#e9f5ff"];
  const bh = Math.ceil(H / bands.length);
  for (let i = 0; i < bands.length; i++) g.rect(0, i * bh, W, bh, bands[i]);
  // ordered dither strip between bands for a 16-bit gradient feel
  for (let i = 1; i < bands.length; i++) {
    const y0 = i * bh;
    for (let x = 0; x < W; x += 2) {
      for (let k = 0; k < 4; k++) {
        const y = y0 - 4 + k;
        if ((x / 2 + k + i) % 2 === 0) g.set(x, y, bands[i]);
        if ((x / 2 + k + i) % 4 === 0) g.set(x + 1, y, bands[i - 1]);
      }
    }
  }
  // deterministic pseudo-random stars / sparkles
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  if (night) {
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rnd() * W),
        y = Math.floor(rnd() * 110),
        b = rnd();
      g.set(x, y, b > 0.7 ? "#fff8d0" : b > 0.4 ? "#bfd4ff" : "#7e93d8");
      if (b > 0.93) {
        g.set(x - 1, y, "#fff8d0");
        g.set(x + 1, y, "#fff8d0");
        g.set(x, y - 1, "#fff8d0");
        g.set(x, y + 1, "#fff8d0");
      }
    }
    // crescent moon
    g.ellipse(270, 34, 16, 16, "#fff3b8");
    g.ellipse(277, 30, 14, 14, "#101742");
  } else {
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(rnd() * W),
        y = 6 + Math.floor(rnd() * 90);
      g.rect(x, y, 1, 1, "#ffffff");
      if (rnd() > 0.6) g.rect(x - 1, y, 3, 1, "#ffffff");
    }
    // pixel sun
    g.ellipse(262, 40, 22, 22, "#fff0a8");
    g.ellipse(262, 40, 17, 17, "#fffbe0");
    for (let a = 0; a < 12; a++) {
      const ang = (a * Math.PI) / 6;
      g.rect(
        Math.round(262 + Math.cos(ang) * 28),
        Math.round(40 + Math.sin(ang) * 28),
        2,
        2,
        "#fff0a8",
      );
    }
  }
  // pixel clouds
  const cloud = (cx, cy, s, col, shade) => {
    g.ellipse(cx, cy, 18 * s, 6 * s, col);
    g.ellipse(cx - 8 * s, cy + 1 * s, 10 * s, 5 * s, col);
    g.ellipse(cx + 7 * s, cy + 1 * s, 12 * s, 5.5 * s, col);
    g.ellipse(cx + 1 * s, cy - 3 * s, 9 * s, 5 * s, col);
    g.rect(Math.round(cx - 18 * s), Math.round(cy + 4 * s), Math.round(36 * s), 1, shade);
  };
  const cc = night ? "#3b4a8f" : "#ffffff",
    cs = night ? "#27326e" : "#cfe4fb";
  cloud(46, 34, 1.0, cc, cs);
  cloud(148, 22, 0.8, cc, cs);
  cloud(222, 62, 0.9, cc, cs);
  cloud(98, 70, 0.7, cc, cs);
  // far hills / skyline
  if (night) {
    g.rect(0, 150, W, 30, "#0a0f2a");
    for (let x = 0; x < W; x += 14) {
      const h = 18 + Math.floor(rnd() * 26);
      g.rect(x, 150 - h, 10, h, "#121a44");
      for (let wy = 150 - h + 4; wy < 146; wy += 6)
        for (let wx = x + 2; wx < x + 9; wx += 3)
          if (rnd() > 0.35) g.rect(wx, wy, 2, 2, rnd() > 0.5 ? "#ffd86b" : "#7fe8ff");
    }
  } else {
    g.ellipse(50, 172, 70, 30, "#5fc28f");
    g.ellipse(170, 178, 90, 34, "#48b07c");
    g.ellipse(290, 174, 68, 30, "#6fd09b");
    g.rect(0, 166, W, 14, "#3fa372");
  }
  g.rect(0, 0, W, 2, night ? "#05081c" : "#2c63bd");
  return g;
}

// Raw 1920x1080 transparent CRT overlay (scanlines + vignette), not grid-based.
function makeCrtOverlay() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080" preserveAspectRatio="none">
  <defs>
    <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect x="0" y="0" width="4" height="1.2" fill="#000000" opacity="0.22"/>
    </pattern>
    <pattern id="rgb" width="6" height="6" patternUnits="userSpaceOnUse">
      <rect x="0" y="0" width="1" height="6" fill="#ff0040" opacity="0.035"/>
      <rect x="2" y="0" width="1" height="6" fill="#00ff66" opacity="0.035"/>
      <rect x="4" y="0" width="1" height="6" fill="#0040ff" opacity="0.035"/>
    </pattern>
    <radialGradient id="vig" cx="50%" cy="50%" r="72%">
      <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000814" stop-opacity="0.55"/>
    </radialGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.07"/>
      <stop offset="22%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.10"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#rgb)"/>
  <rect width="1920" height="1080" fill="url(#scan)"/>
  <rect width="1920" height="1080" fill="url(#glass)"/>
  <rect width="1920" height="1080" fill="url(#vig)"/>
</svg>`;
}

const sprites = {
  "avatar-ex-jefe": makePig(),
  "avatar-corina": makeCorina(),
  whale: makeWhale(),
  "whale-detective": makeWhaleDetective(),
  "whale-crowd": makeWhaleCrowd(),
  heart: makeHeart(),
  coin: makeCoin(),
  star: makeStar(),
  cloud: makeCloud(),
  "prop-loupe": propLoupe(),
  "prop-keyboard": propKeyboard(),
  "prop-backpack": propBackpack(),
  "prop-book": propBook(),
  "prop-phone": propPhone(),
  "prop-celebration": propCelebration(),
  "prop-gamepad": propGamepad(),
  "prop-starburst": propStarBurst(),
};
for (const [name, grid] of Object.entries(sprites)) {
  await writeFile(path.join(artDir, `${name}.svg`), grid.svg(), "utf8");
}
// Backdrops rendered as full-frame 1920x1080 SVGs (horizontally stretched by CSS in vertical).
await writeFile(path.join(artDir, "sky-day.svg"), makeSky(false).svg(), "utf8");
await writeFile(path.join(artDir, "sky-night.svg"), makeSky(true).svg(), "utf8");
await writeFile(path.join(artDir, "crt-overlay.svg"), makeCrtOverlay(), "utf8");

// Rasterize square avatars (512x512 PNG) with the real browser engine.
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
for (const name of ["avatar-ex-jefe", "avatar-corina"]) {
  await page.goto(`file:///${path.join(artDir, `${name}.svg`).replaceAll("\\", "/")}`);
  await page.screenshot({
    path: path.join(artDir, `${name}.png`),
    clip: { x: 0, y: 0, width: 512, height: 512 },
  });
}
// Rasterize the whale at 640x400 (transparent background).
const whalePage = await browser.newPage({
  viewport: { width: 640, height: 400 },
  deviceScaleFactor: 1,
});
await whalePage.setContent(
  `<style>html,body{margin:0;background:transparent}img{display:block;width:640px;height:400px}</style><img src="file:///${path.join(artDir, "whale.svg").replaceAll("\\", "/")}">`,
);
await whalePage.waitForTimeout(300);
await whalePage.screenshot({ path: path.join(artDir, "whale.png"), omitBackground: true });
await browser.close();
console.log("Generated pixel art:", Object.keys(sprites).join(", "));
