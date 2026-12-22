// Single source of truth for the 90 s "SilverChat 16-Bit Celebration" film.
// Used by scripts/build-film.mjs (dev-only generator; outputs are committed).

export const DURATION = 90;
export const FPS = 30;
export const BPM = 120;
export const BEAT = 60 / BPM; // 0.5 s

export const CAPTURES = {
  1: "01-conversacion-familia",
  2: "02-lista-chats",
  3: "03-llamada",
  4: "04-historias",
  5: "05-canal",
  6: "06-comunidad",
  7: "07-tarjeta-familia",
};

export const LEVELS = [
  {
    n: 1, start: 0, end: 6, name: "PRESS START",
    theme: { sky1: "#071120", sky2: "#0D2140", acc: "#38BDF8", acc2: "#FFD23F", cab: "#27408B", cabD: "#101B3D", fl1: "#16305A", fl2: "#0B1830", mk1: "#0E1B3D", mk2: "#132656" },
    icons: ["icon-star", "icon-cloud", "icon-coin", "icon-bubble"],
  },
  {
    n: 2, start: 6, end: 13, name: "SILVERCHAT",
    theme: { sky1: "#080F2A", sky2: "#12235C", acc: "#4D6BFE", acc2: "#38BDF8", cab: "#2B3FCE", cabD: "#121A55", fl1: "#12215A", fl2: "#0A1333", mk1: "#0D1440", mk2: "#141F5C" },
    icons: ["icon-star", "icon-heart", "icon-bubble", "icon-badge-s"],
  },
  {
    n: 3, start: 13, end: 21, name: "CONVERSACIÓN",
    theme: { sky1: "#05161F", sky2: "#0A2A3A", acc: "#38BDF8", acc2: "#FF4D8D", cab: "#155E75", cabD: "#0A2A36", fl1: "#0E3445", fl2: "#071C26", mk1: "#08202C", mk2: "#0C2E3D" },
    icons: ["icon-bubble", "icon-heart", "icon-note", "icon-star"],
  },
  {
    n: 4, start: 21, end: 27, name: "TUS CHATS",
    theme: { sky1: "#110B2B", sky2: "#24124F", acc: "#8B5CF6", acc2: "#FFD23F", cab: "#5432C4", cabD: "#1D1250", fl1: "#2A1660", fl2: "#150B36", mk1: "#160D3D", mk2: "#211354" },
    icons: ["icon-bubble", "icon-flag", "icon-star", "icon-coin"],
  },
  {
    n: 5, start: 27, end: 39, name: "GRUPOS Y VOZ",
    theme: { sky1: "#1C0A24", sky2: "#34103E", acc: "#FF4D8D", acc2: "#FFD23F", cab: "#9A2D6A", cabD: "#3A1036", fl1: "#4A164A", fl2: "#250B2A", mk1: "#2A0C2E", mk2: "#3D123F" },
    icons: ["icon-heart", "icon-note", "icon-star", "icon-crown"],
  },
  {
    n: 6, start: 39, end: 51, name: "MINI-JUEGOS",
    theme: { sky1: "#0C1234", sky2: "#1B2466", acc: "#FFD23F", acc2: "#3DFF8B", cab: "#2F3E9E", cabD: "#131A4A", fl1: "#1D2A70", fl2: "#0C1238", mk1: "#121A4D", mk2: "#1B2666" },
    icons: ["icon-phone", "icon-camera", "icon-tv", "icon-house"],
  },
  {
    n: 7, start: 51, end: 61, name: "NIVEL SECRETO",
    theme: { sky1: "#04080F", sky2: "#0A1622", acc: "#3DFF8B", acc2: "#38BDF8", cab: "#164A3A", cabD: "#0A2019", fl1: "#0C2A24", fl2: "#06140F", mk1: "#081A16", mk2: "#0C251E" },
    icons: ["icon-lock", "icon-magnifier", "icon-shield", "icon-star"],
  },
  {
    n: 8, start: 61, end: 71, name: "TU GRUPO",
    theme: { sky1: "#1A0E14", sky2: "#351A22", acc: "#FF8A3D", acc2: "#FFD23F", cab: "#B04A1E", cabD: "#3D170D", fl1: "#4B1E14", fl2: "#24100A", mk1: "#2B1009", mk2: "#3D180D" },
    icons: ["icon-house", "icon-heart", "icon-star", "icon-crown"],
  },
  {
    n: 9, start: 71, end: 80, name: "COLECCIÓN",
    theme: { sky1: "#100D33", sky2: "#23176B", acc: "#FFD23F", acc2: "#38BDF8", cab: "#3D35B8", cabD: "#16114F", fl1: "#261D74", fl2: "#110D3A", mk1: "#141046", mk2: "#1E1760" },
    icons: ["icon-cartridge", "icon-star", "icon-trophy", "icon-crown"],
  },
  {
    n: 10, start: 80, end: 90, name: "CELEBRACIÓN",
    theme: { sky1: "#0A0F2E", sky2: "#1C1452", acc: "#FFD23F", acc2: "#FF4D8D", cab: "#C4951A", cabD: "#3D2B08", fl1: "#3A2B7A", fl2: "#140F3A", mk1: "#1A1247", mk2: "#271B63" },
    icons: ["icon-trophy", "icon-crown", "icon-star", "icon-firework"],
  },
];

// Camera helper: focus point in normalized capture coordinates (0..1) and scale
// (1 = capture fits the screen window's short side).
const C = (s0, fx0, fy0, s1, fx1, fy1) => ({ s: [s0, s1], fx: [fx0, fx1], fy: [fy0, fy1] });

// Shot list: 48 shots. Durations follow the approved 120 BPM cut plan.
// w = whale motion descriptor: "L", "R", "L>R", "R>L", "<slot>|<slot>@<frac>".
const S = (sec, start, dur, cap, pose, w, camV, camH, extra = {}) => ({
  sec, start, dur, cap, pose, w, camV, camH, ...extra,
});

const SHOT_ROWS = [
  // E1 0-6: 4 x 1.5 s
  S(1, 0, 1.5, 1, "point", "L", C(1.12, 0.5, 0.16, 1.22, 0.5, 0.26), C(1.30, 0.5, 0.36, 1.35, 0.5, 0.40), { icons: ["icon-star", "icon-coin", "icon-bubble", "icon-cloud"] }),
  S(1, 1.5, 1.5, 1, "point", "L", C(1.22, 0.5, 0.24, 1.34, 0.5, 0.40), C(1.35, 0.52, 0.42, 1.25, 0.5, 0.42), { icons: ["icon-star", "icon-note", "icon-heart", "icon-coin"] }),
  S(1, 3, 1.5, 2, "dash", "L>R", C(1.05, 0.5, 0.16, 1.12, 0.5, 0.30), C(1.30, 0.38, 0.42, 1.38, 0.38, 0.46), { icons: ["icon-bubble", "icon-star", "icon-flag", "icon-coin"] }),
  S(1, 4.5, 1.5, 2, "cheer", "R", C(1.16, 0.5, 0.48, 1.22, 0.5, 0.64), C(1.38, 0.38, 0.58, 1.25, 0.5, 0.50), { icons: ["icon-bubble", "icon-phone", "icon-camera", "icon-star"] }),
  // E2 6-13: 4 x 1.75 s
  S(2, 6, 1.75, 2, "idle", "R", C(1.10, 0.5, 0.30, 1.16, 0.5, 0.48), C(1.28, 0.38, 0.46, 1.34, 0.38, 0.52), { icons: ["icon-badge-s", "icon-star", "icon-bubble", "icon-heart"] }),
  S(2, 7.75, 1.75, 2, "dance", "R", C(1.18, 0.5, 0.62, 1.12, 0.5, 0.74), C(1.34, 0.38, 0.60, 1.26, 0.42, 0.56), { icons: ["icon-bubble", "icon-coin", "icon-star", "icon-flag"] }),
  S(2, 9.5, 1.75, 1, "point", "R>L", C(1.08, 0.5, 0.62, 1.16, 0.5, 0.80), C(1.25, 0.55, 0.55, 1.34, 0.55, 0.58), { icons: ["icon-phone", "icon-camera", "icon-heart", "icon-bubble"] }),
  S(2, 11.25, 1.75, 7, "cheer", "L", C(1.06, 0.5, 0.22, 1.12, 0.5, 0.38), C(1.20, 0.55, 0.45, 1.28, 0.55, 0.50), { icons: ["icon-house", "icon-heart", "icon-star", "icon-crown"] }),
  // E3 13-21: 4 x 2 s
  S(3, 13, 2, 1, "point", "L", C(1.26, 0.5, 0.34, 1.38, 0.52, 0.36), C(1.45, 0.50, 0.40, 1.55, 0.46, 0.42), { icons: ["icon-bubble", "icon-heart", "icon-note", "icon-star"] }),
  S(3, 15, 2, 1, "headphones", "L", C(1.38, 0.5, 0.52, 1.48, 0.38, 0.54), C(1.55, 0.44, 0.58, 1.65, 0.42, 0.60), { icons: ["icon-note", "icon-heart", "icon-star", "icon-bubble"] }),
  S(3, 17, 2, 1, "point", "L>R", C(1.18, 0.5, 0.22, 1.28, 0.5, 0.34), C(1.40, 0.55, 0.26, 1.50, 0.55, 0.34), { icons: ["icon-bubble", "icon-phone", "icon-heart", "icon-star"] }),
  S(3, 19, 2, 1, "cheer", "R>L", C(1.24, 0.5, 0.42, 1.12, 0.5, 0.56), C(1.45, 0.52, 0.42, 1.22, 0.50, 0.46), { icons: ["icon-heart", "icon-note", "icon-star", "icon-bubble"] }),
  // E4 21-27: 4 x 1.5 s
  S(4, 21, 1.5, 2, "idle", "L>R", C(1.06, 0.5, 0.22, 1.14, 0.5, 0.36), C(1.34, 0.38, 0.42, 1.40, 0.38, 0.50), { icons: ["icon-bubble", "icon-star", "icon-flag", "icon-coin"] }),
  S(4, 22.5, 1.5, 2, "point", "R", C(1.18, 0.5, 0.44, 1.28, 0.5, 0.52), C(1.42, 0.40, 0.56, 1.50, 0.38, 0.58), { icons: ["icon-bubble", "icon-heart", "icon-coin", "icon-star"] }),
  S(4, 24, 1.5, 2, "dash", "R", C(1.18, 0.5, 0.62, 1.28, 0.5, 0.78), C(1.38, 0.40, 0.64, 1.46, 0.38, 0.68), { icons: ["icon-flag", "icon-star", "icon-bubble", "icon-coin"] }),
  S(4, 25.5, 1.5, 2, "cheer", "R", C(1.12, 0.5, 0.48, 1.24, 0.5, 0.56), C(1.30, 0.42, 0.50, 1.42, 0.40, 0.54), { icons: ["icon-flag", "icon-star", "icon-heart", "icon-coin"] }),
  // E5 27-39: 6 x 2 s
  S(5, 27, 2, 1, "point", "R>L", C(1.16, 0.52, 0.30, 1.26, 0.52, 0.40), C(1.42, 0.52, 0.42, 1.52, 0.50, 0.46), { icons: ["icon-heart", "icon-note", "icon-star", "icon-bubble"] }),
  S(5, 29, 2, 1, "point", "L", C(1.28, 0.50, 0.38, 1.40, 0.42, 0.46), C(1.52, 0.48, 0.48, 1.62, 0.42, 0.56), { icons: ["icon-heart", "icon-bubble", "icon-note", "icon-star"] }),
  S(5, 31, 2, 1, "cheer", "L", C(1.16, 0.50, 0.462, 1.28, 0.50, 0.462), C(1.34, 0.40, 0.512, 1.46, 0.38, 0.512), { icons: ["icon-heart", "icon-star", "icon-heart", "icon-crown"] }),
  S(5, 33, 2, 1, "headphones", "L", C(1.20, 0.50, 0.60, 1.36, 0.48, 0.64), C(1.36, 0.44, 0.58, 1.50, 0.42, 0.62), { icons: ["icon-note", "icon-heart", "icon-star", "icon-note"] }),
  S(5, 35, 2, 1, "headphones", "L>R", C(1.36, 0.48, 0.64, 1.16, 0.50, 0.56), C(1.50, 0.42, 0.62, 1.26, 0.46, 0.56), { icons: ["icon-note", "icon-star", "icon-heart", "icon-crown"] }),
  S(5, 37, 2, 1, "dance", "R", C(1.22, 0.50, 0.40, 1.10, 0.50, 0.30), C(1.36, 0.50, 0.46, 1.20, 0.50, 0.48), { icons: ["icon-heart", "icon-star", "icon-crown", "icon-note"] }),
  // E6 39-51: 8 x 1.5 s (two sub-cuts per feature)
  S(6, 39, 1.5, 3, "headphones", "R", C(1.06, 0.50, 0.18, 1.12, 0.50, 0.32), C(1.26, 0.50, 0.44, 1.32, 0.50, 0.52), { icons: ["icon-phone", "icon-star", "icon-heart", "icon-bubble"] }),
  S(6, 40.5, 1.5, 3, "headphones", "R", C(1.16, 0.50, 0.48, 1.26, 0.50, 0.56), C(1.36, 0.50, 0.56, 1.46, 0.50, 0.58), { icons: ["icon-phone", "icon-camera", "icon-star", "icon-heart"] }),
  S(6, 42, 1.5, 4, "point", "R", C(1.04, 0.50, 0.20, 1.10, 0.50, 0.38), C(1.20, 0.50, 0.42, 1.28, 0.50, 0.50), { icons: ["icon-camera", "icon-star", "icon-heart", "icon-bubble"] }),
  S(6, 43.5, 1.5, 4, "cheer", "R", C(1.12, 0.50, 0.46, 1.24, 0.50, 0.52), C(1.30, 0.50, 0.48, 1.44, 0.50, 0.52), { icons: ["icon-camera", "icon-note", "icon-star", "icon-crown"] }),
  S(6, 45, 1.5, 5, "point", "R>L", C(1.06, 0.50, 0.18, 1.14, 0.50, 0.32), C(1.26, 0.55, 0.42, 1.34, 0.55, 0.52), { icons: ["icon-tv", "icon-star", "icon-flag", "icon-bubble"] }),
  S(6, 46.5, 1.5, 5, "point", "L", C(1.16, 0.50, 0.56, 1.26, 0.50, 0.68), C(1.38, 0.55, 0.58, 1.48, 0.55, 0.62), { icons: ["icon-tv", "icon-heart", "icon-star", "icon-flag"] }),
  S(6, 48, 1.5, 6, "cheer", "L", C(1.06, 0.50, 0.20, 1.12, 0.50, 0.34), C(1.26, 0.50, 0.44, 1.34, 0.50, 0.52), { icons: ["icon-house", "icon-star", "icon-heart", "icon-bubble"] }),
  S(6, 49.5, 1.5, 6, "dance", "L", C(1.14, 0.50, 0.42, 1.24, 0.50, 0.56), C(1.38, 0.50, 0.54, 1.48, 0.50, 0.58), { icons: ["icon-house", "icon-crown", "icon-star", "icon-coin"] }),
  // E7 51-61: 5 x 2 s (secret level; zoom to the real encryption pill)
  S(7, 51, 2, 1, "detective", "L>R", C(1.02, 0.50, 0.18, 1.10, 0.50, 0.33), C(1.04, 0.555, 0.26, 1.34, 0.555, 0.34), { icons: ["icon-lock", "icon-magnifier", "icon-star", "icon-shield"] }),
  S(7, 53, 2, 1, "detective", "R", C(1.10, 0.50, 0.33, 1.10, 0.50, 0.42), C(1.34, 0.555, 0.34, 1.48, 0.555, 0.40), { icons: ["icon-lock", "icon-magnifier", "icon-shield", "icon-star"] }),
  S(7, 55, 2, 1, "detective", "R>L", C(1.10, 0.50, 0.42, 1.10, 0.50, 0.46), C(1.48, 0.555, 0.40, 1.42, 0.555, 0.44), { icons: ["icon-magnifier", "icon-lock", "icon-shield", "icon-heart"] }),
  S(7, 57, 2, 1, "detective", "L", C(1.10, 0.50, 0.46, 1.10, 0.50, 0.62), C(1.42, 0.555, 0.44, 1.22, 0.54, 0.52), { icons: ["icon-unlock", "icon-shield", "icon-star", "icon-check"] }),
  S(7, 59, 2, 1, "cheer", "L|R@0.35", C(1.10, 0.50, 0.62, 1.04, 0.50, 0.50), C(1.22, 0.54, 0.52, 1.04, 0.50, 0.46), { icons: ["icon-unlock", "icon-star", "icon-check", "icon-crown"] }),
  // E8 61-71: 4 x 2.5 s
  S(8, 61, 2.5, 7, "point", "R", C(1.06, 0.50, 0.10, 1.12, 0.50, 0.24), C(1.22, 0.55, 0.36, 1.30, 0.60, 0.44), { icons: ["icon-house", "icon-heart", "icon-star", "icon-crown"] }),
  S(8, 63.5, 2.5, 7, "cheer", "R|L@0.80", C(1.16, 0.50, 0.38, 1.24, 0.50, 0.46), C(1.38, 0.62, 0.42, 1.46, 0.62, 0.46), { icons: ["icon-house", "icon-star", "icon-heart", "icon-crown"] }),
  S(8, 66, 2.5, 6, "point", "L", C(1.08, 0.50, 0.30, 1.16, 0.50, 0.46), C(1.28, 0.50, 0.46, 1.36, 0.50, 0.54), { icons: ["icon-house", "icon-bubble", "icon-heart", "icon-star"] }),
  S(8, 68.5, 2.5, 7, "dance", "L|R@0.76", C(1.22, 0.50, 0.52, 1.30, 0.50, 0.58), C(1.40, 0.62, 0.56, 1.30, 0.58, 0.60), { icons: ["icon-heart", "icon-crown", "icon-house", "icon-coin"] }),
  // E9 71-80: 4 x 2.25 s
  S(9, 71, 2.25, 7, "point", "R", C(1.34, 0.50, 0.50, 1.46, 0.50, 0.56), C(1.44, 0.62, 0.60, 1.52, 0.62, 0.62), { icons: ["icon-cartridge", "icon-star", "icon-trophy", "icon-coin"] }),
  S(9, 73.25, 2.25, 7, "point", "R|L@0.511", C(1.30, 0.50, 0.82, 1.20, 0.50, 0.70), C(1.36, 0.60, 0.52, 1.22, 0.52, 0.50), { icons: ["icon-cartridge", "icon-star", "icon-crown", "icon-coin"] }),
  S(9, 75.5, 2.25, 7, "cheer", "L", C(1.12, 0.50, 0.42, 1.24, 0.50, 0.48), C(1.20, 0.55, 0.46, 1.34, 0.58, 0.50), { icons: ["icon-trophy", "icon-cartridge", "icon-star", "icon-crown"] }),
  S(9, 77.75, 2.25, 7, "tears", "L|R@0.556", C(1.10, 0.50, 0.36, 1.26, 0.50, 0.46), C(1.26, 0.56, 0.44, 1.38, 0.58, 0.52), { icons: ["icon-trophy", "icon-cartridge", "icon-star", "icon-heart"] }),
  // E10 80-90: 5 x 2 s (celebration and final card)
  S(10, 80, 2, null, "trophy", "R", null, null, { stage: "partyA" }),
  S(10, 82, 2, null, "tears", "R", null, null, { stage: "partyB" }),
  S(10, 84, 2, null, "point", "L", null, null, { stage: "card" }),
  S(10, 86, 2, null, "cheer", "L", null, null, { stage: "cardParty" }),
  S(10, 88, 2, null, "wave", "L", null, null, { stage: "cardFinal" }),
];

export const SHOTS = SHOT_ROWS.map((s, i) => ({
  ...s,
  n: i + 1,
  id: `s${String(i + 1).padStart(2, "0")}`,
}));

export const STAMPS = [
  { t0: 39.10, t1: 41.90, text: "MINI-JUEGO 1/4", phase: "e6a" },
  { t0: 42.10, t1: 44.90, text: "MINI-JUEGO 2/4", phase: "e6b" },
  { t0: 45.10, t1: 47.90, text: "MINI-JUEGO 3/4", phase: "e6c" },
  { t0: 48.10, t1: 50.85, text: "MINI-JUEGO 4/4", phase: "e6d" },
  { t0: 74.95, t1: 79.70, text: "DEMO EN DESARROLLO", phase: "e9b" },
  { t0: 80.10, t1: 83.70, text: "GAME CLEAR", phase: "e10a" },
];

// Copy phases: text persists 2-4 s while shots change underneath.
// Markup inside title: *word* = gold accent, _word_ = cyan accent, | = line break.
export const PHASES = [
  { id: "e1a", t0: 0.15, t1: 2.95, title: "Habla con los|*tuyos.*", sub: "Mensajes, llamadas y novedades en una sola app." },
  { id: "e1b", t0: 3.15, t1: 5.90, title: "Todo en una|*sola app.*", sub: "Mensajes, llamadas y novedades." },
  { id: "e2a", t0: 6.15, t1: 9.35, title: "*Silver*_Chat_", sub: "Cerca de ti, siempre." },
  { id: "e2b", t0: 9.65, t1: 12.85, title: "La app para hablar|con los *tuyos.*", sub: "Simple, cercana y siempre a mano." },
  { id: "e3a", t0: 13.15, t1: 16.75, title: "Conversaciones que|se sienten *cerca.*", sub: "Grupos, notas de voz y reacciones." },
  { id: "e3b", t0: 17.00, t1: 20.85, title: "Cada mensaje|*cuenta.*", sub: "Grupos, notas de voz y reacciones." },
  { id: "e4a", t0: 21.15, t1: 24.35, title: "Todos tus chats,|en *orden.*", sub: "Lo importante, a un vistazo." },
  { id: "e4b", t0: 24.65, t1: 26.85, title: "¡Nivel *superado!*", sub: "Tus chats, listos para la acción." },
  { id: "e5a", t0: 27.15, t1: 30.55, title: "Grupos, voz|y *reacciones.*", sub: "Lo que importa, dicho a tu manera." },
  { id: "e5b", t0: 30.85, t1: 33.85, title: "Reacciona|en un *toque.*", sub: "Un corazón lo dice todo." },
  { id: "e5c", t0: 34.05, t1: 36.85, title: "Tu voz, más cerca|que *nunca.*", sub: "Notas de voz con toda la emoción." },
  { id: "e5d", t0: 36.98, t1: 38.92, title: "Un grupo,|mil *momentos.*", sub: "Mensajes, voz y reacciones en acción." },
  { id: "e6a", t0: 39.10, t1: 41.90, title: "Llamadas con|los *tuyos.*", sub: "Voz y vídeo, cuando lo necesitas." },
  { id: "e6b", t0: 42.10, t1: 44.90, title: "Novedades|que *compartir.*", sub: "Historias y canales, en un lugar." },
  { id: "e6c", t0: 45.10, t1: 47.90, title: "Canales que te|mantienen al *día.*", sub: "Sigue lo que te interesa." },
  { id: "e6d", t0: 48.10, t1: 50.85, title: "Comunidades|que *suman.*", sub: "Un espacio para cada grupo." },
  {
    id: "e7a", t0: 51.15, t1: 55.60, title: "Cifrado de|extremo a *extremo.*",
    sub: "Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos.",
    quote: true, lock: true,
  },
  { id: "e7b", t0: 55.90, t1: 60.80, title: "¡Nivel secreto|*superado!*", sub: "Candado desbloqueado. Sigamos jugando." },
  { id: "e8a", t0: 61.15, t1: 65.60, title: "Tu grupo,|a tu *manera.*", sub: "Nombre, foto y descripción." },
  { id: "e8b", t0: 65.90, t1: 70.75, title: "Reúne a|los *tuyos.*", sub: "Un espacio solo para vosotros." },
  { id: "e9a", t0: 71.15, t1: 74.60, title: "Y esto es solo|el *principio.*", sub: "Tres tarjetas para tu colección." },
  { id: "e9b", t0: 74.95, t1: 79.70, title: "¡Sí, lo hemos|*conseguido!*", sub: "Demo en desarrollo · ¡Vamos por más!" },
  { id: "e10a", t0: 80.10, t1: 83.70, title: "¡Sí, lo hemos|*conseguido!*", sub: "¡Misión completada! Nivel 10/10" },
];

// Speech bubbles (mascot voice). Dock side is derived from the whale slot.
export const BUBBLES = [
  { id: "b1", t0: 0.65, t1: 2.90, text: "¡Mira esto!" },
  { id: "b2", t0: 6.60, t1: 9.10, text: "¡Qué emoción!" },
  { id: "b3", t0: 13.40, t1: 16.50, text: "¡Mira esto!" },
  { id: "b4", t0: 24.85, t1: 26.80, text: "¡Lo logramos!" },
  { id: "b5", t0: 30.95, t1: 33.80, text: "¡Qué emoción!" },
  { id: "b6", t0: 42.25, t1: 44.80, text: "¡Mira esto!" },
  { id: "b7", t0: 48.30, t1: 50.60, text: "¡Vamos por más!" },
  { id: "b8", t0: 53.00, t1: 55.00, text: "¡Mira esto!" },
  { id: "b9", t0: 57.30, t1: 59.70, text: "¡Lo logramos!" },
  { id: "b10", t0: 61.50, t1: 65.50, text: "¡Qué emoción!" },
  { id: "b11", t0: 66.10, t1: 70.40, text: "¡Vamos por más!" },
  { id: "b12", t0: 71.40, t1: 74.40, text: "¡Esto es solo el comienzo!" },
  { id: "b13", t0: 75.70, t1: 79.00, text: "¡Vamos por más!" },
  { id: "b14", t0: 80.30, t1: 83.20, text: "¡Lo logramos!" },
  { id: "b15", t0: 84.30, t1: 87.20, text: "¡Vamos por más!" },
  { id: "b16", t0: 87.45, t1: 89.15, text: "¡Gracias por jugar!" },
];

// Final card timing (E10B + E10C).
export const FINAL = {
  t0: 84.05,
  contT: 87.95,
  endT: 89.4,
  blackT: 89.05,
  blackDur: 0.85,
};

// Whale slot positions (top-left of the sprite) per format.
export const SLOTS = {
  v: { L: [200, 1480], R: [610, 1472] },
  h: { L: [170, 800], R: [1470, 800] },
};

// Whale pose animation: which frames exist and how the sprite idles.
export const POSE_FRAMES = {
  idle: [0, 1], dash: [0, 1], jump: [0, 1], point: [0, 1], cheer: [0, 1], dance: [0, 1],
  headphones: [0, 1], detective: [0, 1], trophy: [0], tears: [0, 1], wave: [0, 1],
};

// HUD layout (vertical safe band x 192-888; horizontal 8% margins).
export const HUD = {
  v: { left: 192, top: 48, width: 696, barWidth: 640, markerTravel: 640 - 46 },
  h: { left: 154, top: 30, width: 1612, barWidth: 470, markerTravel: 470 - 44 },
};