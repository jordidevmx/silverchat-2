// Generates the static HyperFrames compositions (index.html horizontal and
// compositions/vertical.html vertical) from one shared 90-second beat sheet.
// Usage: node silverchat-video/scripts/build-film.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");

const pad2 = (n) => String(n).padStart(2, "0");
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const DURATION = 90;

// ---------------------------------------------------------------------------
// Shared beat sheet
// ---------------------------------------------------------------------------
const WORLD_LABELS = [
  [0, "PRESS START"],
  [5, "NIVEL 01 · AJUSTES"],
  [17, "NIVEL 02 · CHATS"],
  [29, "NIVEL 03 · ADJUNTOS"],
  [43, "NIVEL 04 · NOVEDADES"],
  [53, "NIVEL 05 · COMUNIDADES"],
  [63, "NIVEL 06 · LLAMADAS"],
  [80, "LEVEL CLEAR · FINAL"],
];

const POINTS = [
  [0, "000000"],
  [5, "000500"],
  [17, "002400"],
  [29, "004800"],
  [43, "007200"],
  [53, "009000"],
  [63, "011500"],
  [80, "014600"],
  [83.5, "015000"],
  [86, "015200"],
];

const COINS = [
  [0, "×0"],
  [0.5, "×1"],
  [5, "×3"],
  [17, "×7"],
  [29, "×11"],
  [43, "×16"],
  [53, "×21"],
  [63, "×27"],
  [80, "×38"],
  [86, "×42"],
];

const HEARTS = [16.6, 28.6, 42.6, 52.6, 62.6, 79.6];

const AMBIENT_LAYERS = [
  { id: "amb-blue", rgb: "47,140,255", alpha: 0.42 },
  { id: "amb-purple", rgb: "160,92,255", alpha: 0.44 },
  { id: "amb-green", rgb: "46,214,122", alpha: 0.4 },
  { id: "amb-yellow", rgb: "255,214,64", alpha: 0.38 },
  { id: "amb-orange", rgb: "255,138,52", alpha: 0.42 },
  { id: "amb-red", rgb: "255,78,102", alpha: 0.42 },
  { id: "amb-warm", rgb: "96,165,250", alpha: 0.46 },
];

const CLOUDS = [
  { left: "1%", top: "24%", width: 250, drift: 140 },
  { left: "72%", top: "21%", width: 230, drift: -110 },
  { left: "80%", top: "61%", width: 210, drift: 90 },
  { left: "2%", top: "58%", width: 220, drift: -80 },
];

const STARS = [
  ["3%", "19%", 26],
  ["6%", "34%", 18],
  ["94%", "23%", 24],
  ["91%", "48%", 18],
  ["2%", "72%", 22],
  ["95%", "70%", 20],
  ["8%", "90%", 18],
  ["88%", "88%", 26],
  ["14%", "8%", 16],
  ["82%", "7%", 18],
  ["24%", "93%", 16],
  ["70%", "94%", 20],
  ["49%", "4%", 16],
  ["38%", "96%", 16],
];

const WHALES = [
  {
    from: 0,
    to: 5,
    main: "whale.svg",
    prop: null,
    line: "¡Desempolvad el cartucho! Hoy jugamos en cooperativo 🐳🎮",
  },
  {
    from: 5,
    to: 17,
    main: "whale-detective.svg",
    prop: "prop-loupe.svg",
    line: "Chsss… lo que se dice aquí se queda aquí 🕵️🔐",
  },
  {
    from: 17,
    to: 29,
    main: "whale.svg",
    prop: "prop-keyboard.svg",
    line: "Al ex-jefe lo dejamos bloqueadito, que ahí está muy mono 🐷🔒",
  },
  {
    from: 29,
    to: 43,
    main: "whale.svg",
    prop: "prop-backpack.svg",
    line: "En la mochila cabe de todo… ¡hasta una nota de voz! 🎒📎",
  },
  {
    from: 43,
    to: 53,
    main: "whale.svg",
    prop: "prop-book.svg",
    line: "Hoy toca cotilleo fino en el teatro de las historias 🎭📖",
  },
  {
    from: 53,
    to: 63,
    main: "whale-crowd.svg",
    prop: null,
    line: "Avisos solo los tocan admins; del cotilleo nos encargamos todos 🐳👀",
  },
  {
    from: 63,
    to: 80,
    main: "whale.svg",
    prop: "prop-phone.svg",
    line: "¡Que se asomen todos! Hoy hay fiesta en pantalla 📞🎉",
  },
  {
    from: 80,
    to: 90,
    main: "whale.svg",
    prop: "prop-celebration.svg",
    line: "¡Nivel completado! ¿Continuamos? La partida sigue cuando queráis 💙",
  },
];

// Each shot: key = capture basename, frame = "phone" | "tv" (tv only affects
// the vertical layout), in/out in absolute composition seconds.
const WORLDS = [
  {
    id: "w1",
    scene: "scene-w1",
    start: 5,
    end: 17,
    accent: "#38e8ff",
    kicker: "NIVEL 01 · MUNDO 1/6",
    word: "AJUSTES",
    wordClass: "word-default",
    sub: "La sala de mandos",
    chips: [
      ["Claro · Oscuro · Sistema", 5.15],
      ["6 acentos de color", 5.65],
      ["Español / English", 6.15],
      ["Fondos de chat con GIFs", 6.65],
      ["Cuenta y perfil", 10.15],
      ["2FA y códigos de respaldo", 11.15],
      ["Dispositivos activos", 13.15],
      ["Almacenamiento: uso real", 14.15],
      ["Gestión: próximamente", 14.6, "chip-alert"],
      ["Privacidad y E2EE", 15.15],
      ["Notificaciones", 16.15],
    ],
    shots: [
      {
        key: "settings-appearance-light",
        in: 5.0,
        out: 8.0,
        caption: "APARIENCIA · claro / oscuro / sistema · 6 acentos · ES / EN",
      },
      {
        key: "settings-appearance-backgrounds-light",
        in: 8.0,
        out: 10.0,
        caption: "FONDOS DE CHAT · elige fondo, incluidos GIFs",
      },
      {
        key: "settings-account-light",
        in: 10.0,
        out: 11.0,
        caption: "CUENTA · perfil y correo",
        fast: true,
      },
      {
        key: "settings-security-light",
        in: 11.0,
        out: 12.0,
        caption: "SEGURIDAD · verificación en dos pasos (2FA)",
        fast: true,
      },
      {
        key: "settings-backup-codes-light",
        in: 12.0,
        out: 13.0,
        caption: "CÓDIGOS DE RESPALDO · 10 códigos de un solo uso",
        fast: true,
      },
      {
        key: "settings-devices-light",
        in: 13.0,
        out: 14.0,
        caption: "DISPOSITIVOS ACTIVOS · sesiones y cierre remoto",
        fast: true,
      },
      {
        key: "settings-storage-light",
        in: 14.0,
        out: 15.0,
        caption: "ALMACENAMIENTO · uso real · Gestión: próximamente",
        fast: true,
      },
      {
        key: "settings-privacy-light",
        in: 15.0,
        out: 16.0,
        caption: "PRIVACIDAD · cifrado de extremo a extremo (E2EE)",
        fast: true,
      },
      {
        key: "settings-notifications-light",
        in: 16.0,
        out: 17.0,
        caption: "NOTIFICACIONES · avisos, sonidos y permisos",
        fast: true,
      },
    ],
    combo: [
      [10.0, "COMBO x1"],
      [11.0, "COMBO x2"],
      [12.0, "COMBO x3"],
      [13.0, "COMBO x4"],
      [14.0, "COMBO x5"],
      [15.0, "COMBO x6"],
      [16.0, "COMBO x7"],
    ],
    comboOut: 17.0,
  },
  {
    id: "w2",
    scene: "scene-w2",
    start: 17,
    end: 29,
    accent: "#d08bff",
    kicker: "NIVEL 02 · MUNDO 2/6",
    word: "CHATS",
    wordClass: "word-big",
    sub: "La central de mensajes",
    chips: [
      ["Estados: fijado, favorito, borrador", 17.15, "chip-wide"],
      ["No leído, silenciado, archivado", 17.65, "chip-wide"],
      ["Bloqueado: ex-jefe 🐷", 18.15],
      ["7 filtros en combo", 21.1],
      ["Familia · foto real", 24.1],
      ["Todos con foto real o ilustrada", 24.6],
      ["Visor de foto de perfil", 25.1],
      ["ex-jefe: cerdito capitalista", 26.1],
      ["Nuevo chat / grupo / canal", 27.1],
      ["Mensaje a ti mismo", 27.5],
    ],
    shots: [
      {
        key: "chats-list-light",
        in: 17.0,
        out: 21.0,
        caption: "FILTRO · Todos · todos los estados",
      },
      {
        key: "chats-filter-favorites-light",
        in: 21.0,
        out: 21.5,
        caption: "FILTRO · Favoritos",
        fast: true,
        rapid: true,
      },
      {
        key: "chats-filter-unread-light",
        in: 21.5,
        out: 22.0,
        caption: "FILTRO · No leídos",
        fast: true,
        rapid: true,
      },
      {
        key: "chats-filter-groups-light",
        in: 22.0,
        out: 22.5,
        caption: "FILTRO · Grupos",
        fast: true,
        rapid: true,
      },
      {
        key: "chats-filter-archived-light",
        in: 22.5,
        out: 23.0,
        caption: "FILTRO · Archivados",
        fast: true,
        rapid: true,
      },
      {
        key: "chats-filter-muted-light",
        in: 23.0,
        out: 23.5,
        caption: "FILTRO · Silenciados",
        fast: true,
        rapid: true,
      },
      {
        key: "chats-filter-blocked-light",
        in: 23.5,
        out: 24.0,
        caption: "FILTRO · Bloqueados",
        fast: true,
        rapid: true,
      },
      {
        key: "chat-family-light",
        in: 24.0,
        out: 25.0,
        caption: "FAMILIA · 7 miembros · la foto real de familia",
        fast: true,
      },
      {
        key: "avatar-viewer-family-light",
        in: 25.0,
        out: 26.0,
        caption: "VISOR DE FOTO · Familia (foto real)",
        fast: true,
      },
      {
        key: "avatar-viewer-exjefe-light",
        in: 26.0,
        out: 27.0,
        caption: "VISOR DE FOTO · ex-jefe (ilustración, no persona real)",
        fast: true,
      },
      {
        key: "new-chat-dialog-light",
        in: 27.0,
        out: 28.0,
        caption: "NUEVO CHAT · chat, grupo, canal o mensaje a ti mismo",
        fast: true,
      },
      {
        key: "group-members-family-light",
        in: 28.0,
        out: 29.0,
        caption: "FAMILIA · miembros con foto real o ilustrada",
        fast: true,
      },
    ],
    combo: [
      [21.0, "COMBO x1"],
      [21.5, "COMBO x2"],
      [22.0, "COMBO x3"],
      [22.5, "COMBO x4"],
      [23.0, "COMBO x5"],
      [23.5, "COMBO x6"],
      [24.0, "COMBO x7"],
    ],
    comboOut: 24.0,
  },
  {
    id: "w3",
    scene: "scene-w3",
    start: 29,
    end: 43,
    accent: "#8dff7a",
    kicker: "NIVEL 03 · MUNDO 3/6",
    word: "ADJUNTOS",
    wordClass: "word-long",
    sub: "La mochila",
    chips: [
      ["Imagen", 29.15],
      ["Llamada y videollamada", 29.65],
      ["Nota de voz · 00:14", 33.55],
      ["Vídeo", 36.05],
      ["TXT", 38.55],
      ["PDF", 38.8],
      ["DOCX", 39.05],
      ["XLSX", 39.3],
      ["MODO NOCHE: claro → oscuro", 41.8, "chip-alert chip-wide"],
    ],
    shots: [
      {
        key: "attachments-image-light",
        in: 29.0,
        out: 33.5,
        caption: "ADJUNTOS · imagen + nota de voz + registro de llamada grupal",
      },
      {
        key: "attachments-audio-light",
        in: 33.5,
        out: 36.0,
        caption: "NOTA DE VOZ · 00:14",
      },
      {
        key: "attachments-video-light",
        in: 36.0,
        out: 38.5,
        caption: "VÍDEO · reproductor con póster",
      },
      {
        key: "attachments-files-light",
        in: 38.5,
        out: 40.5,
        caption: "ARCHIVOS · TXT, PDF, DOCX y XLSX",
      },
      {
        key: "chat-family-light",
        in: 40.5,
        out: "",
        caption: "FAMILIA · mismo chat, tema claro",
        fast: true,
      },
      {
        key: "chat-family-dark",
        in: 41.75,
        out: "",
        caption: "MODO NOCHE · crossfade claro → oscuro en la misma pantalla",
        crossfade: true,
        fast: true,
      },
    ],
    combo: [
      [33.5, "COMBO x1"],
      [36.0, "COMBO x2"],
      [38.5, "COMBO x3"],
    ],
    comboOut: 40.5,
  },
  {
    id: "w4",
    scene: "scene-w4",
    start: 43,
    end: 53,
    accent: "#ffe45c",
    kicker: "NIVEL 04 · MUNDO 4/6",
    word: "NOVEDADES",
    wordClass: "word-long",
    sub: "El teatro de las historias",
    chips: [
      ["Ver historias", 43.15],
      ["Canales seguidos", 43.65],
      ["Teatro de historias", 43.95],
      ["Añadir historia", 47.05],
      ["Descubrir canales", 48.55],
      ["Explorar canales", 48.8],
      ["Crear canal", 50.05],
      ["Publicar en canal", 51.3],
    ],
    shots: [
      {
        key: "novedades-dark",
        in: 43.0,
        out: 45.5,
        caption: "NOVEDADES · historias, canales seguidos y descubrir",
      },
      {
        key: "story-viewer-dark",
        in: 45.5,
        out: 47.0,
        caption: "VISOR DE HISTORIAS · añadir y ver",
      },
      {
        key: "story-creator-dark",
        in: 47.0,
        out: 48.5,
        caption: "AÑADIR HISTORIA · crear y publicar",
      },
      {
        key: "novedades-explore-dark",
        in: 48.5,
        out: 50.0,
        caption: "EXPLORAR · descubrir canales",
      },
      {
        key: "create-channel-modal-dark",
        in: 50.0,
        out: 51.25,
        caption: "CREAR CANAL · nombre, descripción y visibilidad",
        fast: true,
      },
      {
        key: "channel-view-dark",
        in: 51.25,
        out: 53.0,
        caption: "CANAL · publicaciones y suscripción",
      },
    ],
    combo: [
      [45.5, "COMBO x1"],
      [47.0, "COMBO x2"],
      [48.5, "COMBO x3"],
      [50.0, "COMBO x4"],
      [51.25, "COMBO x5"],
    ],
    comboOut: 53.0,
  },
  {
    id: "w5",
    scene: "scene-w5",
    start: 53,
    end: 63,
    accent: "#ffa14d",
    kicker: "NIVEL 05 · MUNDO 5/6",
    word: "COMUNIDADES",
    wordClass: "word-xlong",
    sub: "La plaza",
    chips: [
      ["Vecinos del barrio", 53.15],
      ["Planes del finde", 53.25],
      ["Lista de chats a la izquierda", 53.5, "chip-wide"],
      ["Chat dentro a la derecha", 53.9, "chip-wide"],
      ["General: cotilleo del barrio", 54.4, "chip-wide"],
      ["Avisos: solo admins y creadores", 57.1, "chip-alert chip-wide"],
      ["Multitud de ballenas 🐳", 57.6],
      ["Comunidad y sus chats", 59.6],
    ],
    shots: [
      {
        key: "community-general-dark",
        in: 53.0,
        out: 57.0,
        caption: "COMUNIDAD · lista de chats a la izquierda · chat dentro a la derecha",
        frame: "tv",
      },
      {
        key: "community-avisos-dark",
        in: 57.0,
        out: 59.5,
        caption: "AVISOS · solo admins y creadores",
        frame: "tv",
      },
      {
        key: "communities-list-dark",
        in: 59.5,
        out: 61.25,
        caption: "COMUNIDADES · Vecinos",
        frame: "tv",
        fast: true,
      },
      {
        key: "community-general-dark",
        in: 61.25,
        out: 63.0,
        caption: "GENERAL · cotilleo",
        frame: "tv",
      },
    ],
    combo: [
      [57.0, "COMBO x1"],
      [57.5, "COMBO x2"],
      [58.5, "COMBO x3"],
    ],
    comboOut: 59.5,
  },
  {
    id: "w6",
    scene: "scene-w6",
    start: 63,
    end: 80,
    accent: "#ff6b81",
    kicker: "NIVEL 06 · MUNDO 6/6",
    word: "LLAMADAS",
    wordClass: "word-mid",
    sub: "La fiesta",
    chips: [
      ["Registro: saliente y entrante", 63.15, "chip-wide"],
      ["Contestada y perdida", 63.65],
      ["Nueva llamada: elige contacto", 67.55, "chip-wide"],
      ["Voz: Peña del barrio · 4", 70.05],
      ["Videollamada familiar · 7/7", 73.5],
      ["Jordi · Angii · Ada", 73.8],
      ["Eduardo · Gibran", 74.3],
      ["Yolanda · Corina", 74.8],
      ["7/7 en llamada", 76.55, "chip-alert"],
    ],
    shots: [
      {
        key: "calls-log-dark",
        in: 63.0,
        out: 66.0,
        caption: "LLAMADAS · registro de voz y vídeo: saliente, entrante, contestada y perdida",
      },
      {
        key: "calls-missed-dark",
        in: 66.0,
        out: 67.5,
        caption: "LLAMADAS PERDIDAS · filtro",
      },
      {
        key: "new-call-picker-dark",
        in: 67.5,
        out: 70.0,
        caption: "NUEVA LLAMADA · selector de contacto (voz, vídeo y grupos)",
      },
      {
        key: "call-community-voice-dark",
        in: 70.0,
        out: 73.5,
        caption: "LLAMADA DE VOZ · Peña del barrio · 4 participantes",
      },
      {
        key: "call-family-video-dark",
        in: 73.5,
        out: 80.0,
        caption: "VIDEOLLAMADA FAMILIAR · Familia · 7/7 en llamada",
        frame: "tv",
      },
    ],
    combo: [
      [66.0, "COMBO x1"],
      [67.5, "COMBO x2"],
      [70.0, "COMBO x3"],
      [73.5, "COMBO x4"],
    ],
    comboOut: 80.0,
  },
];

// ---------------------------------------------------------------------------
// Markup helpers
// ---------------------------------------------------------------------------
function hudHtml() {
  const points = POINTS.map(
    ([at, value]) => `<span class="stat-val" data-at="${at}">${esc(value)}</span>`,
  ).join("");
  const coins = COINS.map(
    ([at, value]) => `<span class="stat-val stat-val-coin" data-at="${at}">${esc(value)}</span>`,
  ).join("");
  const hearts = HEARTS.map(
    (at) =>
      `<span class="heart-slot"><img class="heart-dim" src="assets/art/heart.svg" alt=""><img class="heart-fill" data-at="${at}" src="assets/art/heart.svg" alt=""></span>`,
  ).join("");
  const worlds = WORLD_LABELS.map(
    ([at, label]) => `<span class="hud-world" data-at="${at}">${esc(label)}</span>`,
  ).join("");
  const nodes = [5, 17, 29, 43, 53, 63, 80]
    .map((t) => `<span class="hud-node" style="left:${((t / DURATION) * 100).toFixed(2)}%"></span>`)
    .join("");
  return `
  <header id="hud" class="hud" aria-hidden="true">
    <div class="hud-logo">
      <img class="hud-mascot" src="assets/art/whale.svg" alt="">
      <div class="hud-logo-text">
        <div class="hud-brand">SILVERCHAT <span class="hud-bit">16-BIT</span></div>
        <div class="hud-tag">MODO COOPERATIVO</div>
      </div>
    </div>
    <div class="hud-center">
      <div class="hud-world-wrap">${worlds}</div>
      <div class="hud-progress">
        <div class="hud-progress-track">
          <div id="hud-progress-fill" class="hud-progress-fill"></div>
          ${nodes}
        </div>
      </div>
    </div>
    <div class="hud-stats">
      <div class="stat stat-points">
        <div class="stat-label">PUNTOS</div>
        <div class="stat-stack">${points}</div>
      </div>
      <div class="stat stat-coins">
        <div class="stat-label">MONEDAS</div>
        <div class="stat-stack">${coins}</div>
      </div>
      <div class="stat stat-hearts">
        <div class="stat-label">CORAZONES</div>
        <div class="hearts">${hearts}</div>
      </div>
    </div>
  </header>`;
}

function backgroundHtml() {
  const stars = STARS.map(
    ([left, top, size], i) =>
      `<img class="bg-star" data-index="${i}" src="assets/art/star.svg" alt="" data-layout-ignore style="left:${left};top:${top};width:${size}px">`,
  ).join("");
  const clouds = CLOUDS.map(
    (c, i) =>
      `<img class="bg-cloud" data-index="${i}" data-drift="${c.drift}" src="assets/art/cloud.svg" alt="" data-layout-ignore style="left:${c.left};top:${c.top};width:${c.width}px">`,
  ).join("");
  const amb = AMBIENT_LAYERS.map(
    (a) =>
      `<div class="amb" id="${a.id}" style="background:
        radial-gradient(ellipse 72% 56% at 88% 6%, rgba(${a.rgb},${a.alpha}) 0%, rgba(${a.rgb},0) 68%),
        radial-gradient(ellipse 68% 58% at 6% 96%, rgba(${a.rgb},${a.alpha - 0.1}) 0%, rgba(${a.rgb},0) 68%);"></div>`,
  ).join("");
  return `
  <div id="bg" class="layer-bg" aria-hidden="true" data-layout-allow-overflow>
    <img id="sky-day" class="sky" src="assets/art/sky-day.svg" alt="">
    <img id="sky-night" class="sky" src="assets/art/sky-night.svg" alt="">
    ${amb}
    ${stars}
    ${clouds}
  </div>`;
}

function whaleHtml() {
  const poses = WHALES.map(
    (w) => `
      <div class="whale-pose" data-from="${w.from}" data-to="${w.to}">
        <div class="whale-float">
          <img class="pose-main pose-${w.main.replace(".svg", "")}" src="assets/art/${w.main}" alt="">
          ${w.prop ? `<img class="pose-prop" src="assets/art/${w.prop}" alt="">` : ""}
        </div>
      </div>`,
  ).join("");
  const lines = WHALES.map(
    (w) => `<p class="whale-line" data-from="${w.from}" data-to="${w.to}">${esc(w.line)}</p>`,
  ).join("");
  return `
  <aside id="whale-box" class="whale-box" aria-label="ballenita azul">
    <div class="whale-panel">
      <div class="whale-stage">${poses}</div>
      <div class="whale-copy">
        <div class="whale-sender-row">
          <span class="whale-sender">ballenita azul</span>
          <span class="whale-player">PLAYER 2</span>
        </div>
        <div class="whale-lines">${lines}</div>
      </div>
    </div>
  </aside>`;
}

function chipsHtml(chips) {
  return chips
    .map(([text, at, extra]) => {
      const cls = ["chip", "pop", extra || ""].filter(Boolean).join(" ");
      return `<span class="${cls}" data-at="${at}">${esc(text)}</span>`;
    })
    .join("");
}

function shotHtml(world, shot, index, orientation) {
  const useDesktop = orientation === "horizontal" || shot.frame === "tv";
  const dir = useDesktop ? "desktop" : "mobile";
  const src = `assets/ui/${dir}/${shot.key}.png`;
  const frame = orientation === "vertical" ? (shot.frame === "tv" ? "tv" : "phone") : "screen";
  const inDur = shot.crossfade ? 1.25 : shot.rapid ? 0.14 : shot.fast ? 0.2 : 0.28;
  const outDur = shot.rapid ? 0.12 : 0.16;
  const attrs = [
    `id="${world.id}-shot-${pad2(index + 1)}"`,
    `class="shot"`,
    `data-in="${shot.in}"`,
    shot.out !== "" ? `data-out="${shot.out}"` : "",
    `data-in-dur="${inDur}"`,
    `data-out-dur="${outDur}"`,
    shot.crossfade ? `data-fade="cross"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `
      <div ${attrs}>
        <div class="shot-frame ${frame}">
          <div class="bezel">
            <div class="bezel-inner">
              <div class="screen">
                <img src="${src}" alt="">
              </div>
            </div>
          </div>
        </div>
      </div>`;
}

function railItemsHtml(world) {
  if (!world.shots) return "";
  const items = world.shots
    .map((shot, i) => {
      const cls = shot.crossfade ? "rail-item rail-alert" : "rail-item";
      const next = i + 1 < world.shots.length ? world.shots[i + 1].in : null;
      const outT = next !== null ? next : null;
      const outAttr = outT !== null ? ` data-out="${outT}"` : "";
      return `<span class="${cls}" data-in="${shot.in}"${outAttr}>${esc(shot.caption)}</span>`;
    })
    .join("");
  return `
    <div class="rail" aria-hidden="true">
      <span class="rail-tag">EN PANTALLA</span>
      <div class="rail-items">${items}</div>
    </div>`;
}

function comboHtml(world) {
  if (!world.combo) return "";
  const pops = world.combo
    .map(([at, label], i) => {
      const out = i + 1 < world.combo.length ? world.combo[i + 1][0] : world.comboOut;
      return `<span class="combo-pop pop" data-at="${at}" data-out="${out}">${esc(label)}</span>`;
    })
    .join("");
  return `<div class="combo-stack" aria-hidden="true">${pops}</div>`;
}

function fxHtml(world) {
  if (world.id === "w1") {
    return `
      <div class="fx-detective pop" data-at="15.0" data-out="16.0">
        <img class="fx-e2ee" src="assets/ui/derived/e2ee-notice.png" alt="">
        <div class="fx-det-row">
          <img class="fx-det-whale" src="assets/art/whale-detective.svg" alt="">
          <img class="fx-det-loupe" src="assets/art/prop-loupe.svg" alt="">
          <span class="fx-det-text">Cifrado de extremo a extremo 🔐</span>
        </div>
      </div>`;
  }
  if (world.id === "w3") {
    return `
      <div class="fx-night pop" data-at="41.75">
        <img class="fx-night-icon" src="assets/art/prop-starburst.svg" alt="">
        <span>MODO NOCHE</span>
      </div>`;
  }
  if (world.id === "w6") {
    return `
      <div class="fx-call-badge pop" data-at="76.55">
        <span class="fx-call-num">7/7</span>
        <span class="fx-call-lbl">EN LLAMADA</span>
      </div>`;
  }
  return "";
}

function worldSceneHtml(world, orientation) {
  const shots = world.shots.map((s, i) => shotHtml(world, s, i, orientation)).join("");
  return `
  <section id="${world.scene}" class="clip scene" data-start="${world.start}" data-duration="${world.end - world.start}" data-track-index="0" style="--accent:${world.accent}">
    <div class="scene-inner">
      <div class="title-zone">
        <div class="title-card">
          <div class="t-kicker">${esc(world.kicker)}</div>
          <div class="t-row"><span class="t-bar"></span><h1 class="t-word ${world.wordClass}">${esc(world.word)}</h1></div>
          <p class="t-sub">${esc(world.sub)}</p>
        </div>
        <div class="chips-zone">${chipsHtml(world.chips)}</div>
        <div class="title-deco" aria-hidden="true">
          <img src="assets/art/coin.svg" alt=""><img src="assets/art/star.svg" alt=""><img src="assets/art/heart.svg" alt="">
        </div>
      </div>
      <div class="showcase">${shots}
      </div>
      ${fxHtml(world)}
      ${comboHtml(world)}
      ${railItemsHtml(world)}
    </div>
  </section>`;
}

function startSceneHtml() {
  return `
  <section id="scene-start" class="clip scene scene-start" data-start="0" data-duration="5" data-track-index="0" style="--accent:#ff7bd5">
    <div class="scene-inner">
      <div class="start-card">
        <div class="start-kicker">SILVERCHAT PRESENTA</div>
        <div class="start-logo" id="start-logo"><span class="start-silver">SILVER</span><span class="start-chat">CHAT</span></div>
        <div class="start-mode-row"><span class="start-mode-bar"></span><span class="start-mode">MODO COOPERATIVO</span></div>
        <div class="start-bitrow"><span class="start-bit">16-BIT</span><span class="start-edition">EDICIÓN CELEBRACIÓN · 90 SEGUNDOS</span></div>
        <p class="start-tag">La partida que se juega en familia.</p>
        <div class="start-players">
          <span class="chip pop" data-at="0.4">PLAYER 1 · FAMILIA</span>
          <span class="chip pop" data-at="0.9">PLAYER 2 · BALLENITA AZUL</span>
          <span class="chip pop" data-at="1.4">6 mundos · 6 corazones</span>
        </div>
        <div class="press-start" id="press-start">PRESS START</div>
      </div>
      <div class="start-whale-wrap">
        <img class="start-whale" id="start-whale" src="assets/art/whale.svg" alt="">
      </div>
      <img class="start-spark spark-a" src="assets/art/star.svg" alt="">
      <img class="start-spark spark-b" src="assets/art/star.svg" alt="">
      <img class="start-spark spark-c" src="assets/art/coin.svg" alt="">
      <img class="start-spark spark-d" src="assets/art/heart.svg" alt="">
    </div>
  </section>`;
}

function endSceneHtml() {
  const chips = [
    ["6/6 mundos", 80.2],
    ["7/7 en llamada", 80.6],
    ["Puntos 015200", 81.0],
    ["Monedas ×42", 81.4],
    ["Independiente por diseño", 83.0],
  ];
  return `
  <section id="scene-end" class="clip scene scene-end" data-start="80" data-duration="10" data-track-index="0" style="--accent:#ffe45c">
    <div class="scene-inner">
      <div class="title-zone">
        <div class="title-card">
          <div class="t-kicker">FINAL · 6/6 MUNDOS</div>
          <div class="t-row"><span class="t-bar"></span><h1 class="t-word word-long">LEVEL CLEAR</h1></div>
          <p class="t-sub">¿CONTINUAR?</p>
        </div>
        <div class="chips-zone">${chipsHtml(chips)}</div>
        <div class="title-deco" aria-hidden="true">
          <img src="assets/art/coin.svg" alt=""><img src="assets/art/star.svg" alt=""><img src="assets/art/heart.svg" alt="">
        </div>
      </div>
      <div class="end-panel">
        <img class="end-burst" src="assets/art/prop-starburst.svg" alt="">
        <div class="end-word pop" data-at="80.05">¡NIVEL COMPLETADO!</div>
        <div class="end-stats">
          <div class="end-stat pop" data-at="80.4"><span class="end-num">6/6</span><span class="end-lbl">MUNDOS</span></div>
          <div class="end-stat pop" data-at="80.8"><span class="end-num">7/7</span><span class="end-lbl">EN LLAMADA</span></div>
          <div class="end-stat pop" data-at="81.2"><span class="end-num">015200</span><span class="end-lbl">PUNTOS</span></div>
          <div class="end-stat pop" data-at="81.6"><span class="end-num">×42</span><span class="end-lbl">MONEDAS</span></div>
        </div>
        <div class="end-indep pop" data-at="83.0">Independiente por diseño.</div>
        <div class="end-continue pop" data-at="83.5">
          <span class="end-q">¿CONTINUAR?</span>
          <span class="end-choice"><span class="end-choice-off" data-hide-at="86.0">SÍ</span><span class="end-choice-on pop" data-at="86.0">SÍ</span></span>
          <span class="end-choice end-choice-no"><span class="end-choice-off">NO</span></span>
        </div>
        <p class="end-copy end-copy-a pop" data-at="84.0">Privacidad primero. Cariño siempre.</p>
        <p class="end-copy end-copy-b pop" data-at="85.5">Hecho en casa, para los nuestros.</p>
      </div>
    </div>
  </section>`;
}

function pageHtml(orientation) {
  const layout = orientation;
  const compositionId =
    orientation === "horizontal" ? "silverchat-16bit-horizontal" : "silverchat-16bit-vertical";
  const width = orientation === "horizontal" ? 1920 : 1080;
  const height = orientation === "horizontal" ? 1080 : 1920;
  const scenes = [
    startSceneHtml(),
    ...WORLDS.map((world) => worldSceneHtml(world, orientation)),
    endSceneHtml(),
  ].join("\n");
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=${width}, height=${height}">
    <title>SilverChat 16-bit: Modo Cooperativo (${orientation})</title>
    <link rel="stylesheet" href="assets/css/film.css">
  </head>
  <body data-orient="${orientation}">
    <div
      id="root"
      data-composition-id="${compositionId}"
      data-layout="${layout}"
      data-start="0"
      data-duration="${DURATION}"
      data-width="${width}"
      data-height="${height}"
      data-fps="30"
    >
      ${backgroundHtml()}
      ${scenes}
      ${hudHtml()}
      ${whaleHtml()}
      <div id="final-veil" class="layer-veil" aria-hidden="true"></div>
      <img id="crt" class="crt" src="assets/art/crt-overlay.svg" alt="" data-layout-ignore>
    </div>
    <audio
      id="soundtrack"
      class="clip"
      src="assets/audio/soundtrack-90s.mp3"
      data-start="0"
      data-duration="${DURATION}"
      data-track-index="10"
      data-volume="1"
      preload="auto"
    ></audio>
    <script src="assets/vendor/gsap.min.js"></script>
    <script src="assets/js/film.js"></script>
    <script>
      window.buildSilverchatFilm({ id: "${compositionId}", layout: "${layout}" });
    </script>
  </body>
</html>
`;
}

function write(rel, content) {
  const abs = path.join(projectRoot, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, "utf8");
  console.log(`wrote ${rel} (${content.length} chars)`);
}

write("index.html", pageHtml("horizontal"));
write("compositions/vertical.html", pageHtml("vertical"));
