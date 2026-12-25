// Logic tests for the SilverChat 16-bit film compositions, audio master and
// capture/avatar provenance. Run: node --test silverchat-video/tests/film-logic.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { AVATAR_FILES, createDb, IDS, MEDIA_FILES } from "../scripts/mock/seed.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const COMPOSITIONS = {
  horizontal: {
    file: path.join(root, "index.html"),
    width: 1920,
    height: 1080,
    id: "silverchat-16bit-horizontal",
  },
  vertical: {
    file: path.join(root, "compositions", "vertical.html"),
    width: 1080,
    height: 1920,
    id: "silverchat-16bit-vertical",
  },
};
const FILM_JS = fs.readFileSync(path.join(root, "assets", "js", "film.js"), "utf8");
const FILM_CSS = fs.readFileSync(path.join(root, "assets", "css", "film.css"), "utf8");

const WHALE_LINES = [
  "¡Desempolvad el cartucho! Hoy jugamos en cooperativo 🐳🎮",
  "Chsss… lo que se dice aquí se queda aquí 🕵️🔐",
  "Al ex-jefe lo dejamos bloqueadito, que ahí está muy mono 🐷🔒",
  "En la mochila cabe de todo… ¡hasta una nota de voz! 🎒📎",
  "Hoy toca cotilleo fino en el teatro de las historias 🎭📖",
  "Avisos solo los tocan admins; del cotilleo nos encargamos todos 🐳👀",
  "¡Que se asomen todos! Hoy hay fiesta en pantalla 📞🎉",
  "¡Nivel completado! ¿Continuamos? La partida sigue cuando queráis 💙",
];
const WHALE_WINDOWS = [
  [0, 5],
  [5, 17],
  [17, 29],
  [29, 43],
  [43, 53],
  [53, 63],
  [63, 80],
  [80, 90],
];
const EXPECTED_SCENES = [
  ["scene-start", 0, 5],
  ["scene-w1", 5, 17],
  ["scene-w2", 17, 29],
  ["scene-w3", 29, 43],
  ["scene-w4", 43, 53],
  ["scene-w5", 53, 63],
  ["scene-w6", 63, 80],
  ["scene-end", 80, 90],
];

function read(layout) {
  return fs.readFileSync(COMPOSITIONS[layout].file, "utf8");
}

function visibleText(html) {
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
}

function bodyAttributes(html) {
  const body = html.replace(/<head[\s\S]*?<\/head>/gi, " ");
  const values = [];
  for (const match of body.matchAll(/\b(?:alt|title|aria-label)="([^"]*)"/g)) values.push(match[1]);
  return values.join(" ");
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : null;
}

test("both compositions declare the HyperFrames root, local assets and 90 s soundtrack", () => {
  for (const [layout, meta] of Object.entries(COMPOSITIONS)) {
    const html = read(layout);
    assert.match(html, /^<!doctype html>/i);
    assert.ok(html.includes(`data-composition-id="${meta.id}"`));
    assert.ok(html.includes(`data-layout="${layout}"`));
    assert.ok(html.includes('data-duration="90"'));
    assert.ok(html.includes(`data-width="${meta.width}"`));
    assert.ok(html.includes(`data-height="${meta.height}"`));
    assert.ok(html.includes(`data-fps="30"`));
    assert.ok(html.includes('href="assets/css/film.css"'));
    assert.ok(html.includes('src="assets/vendor/gsap.min.js"'));
    assert.ok(html.includes('src="assets/js/film.js"'));
    assert.ok(
      html.includes(`window.buildSilverchatFilm({ id: "${meta.id}", layout: "${layout}" });`),
    );

    const audio = html.match(/<audio\b[^>]*>/);
    assert.ok(audio, "audio element present");
    assert.equal(attr(audio[0], "id"), "soundtrack");
    assert.equal(attr(audio[0], "src"), "assets/audio/soundtrack-90s.mp3");
    assert.equal(attr(audio[0], "data-start"), "0");
    assert.equal(attr(audio[0], "data-duration"), "90");
    assert.equal(attr(audio[0], "class"), "clip");
    assert.ok(!/<video\b/i.test(html), "no <video> elements are needed");
  }
});

test("scene clips cover 0-90 s contiguously on the approved beat sheet", () => {
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    const scenes = [
      ...html.matchAll(
        /<section id="(scene-[^"]+)" class="([^"]*)" data-start="([\d.]+)" data-duration="([\d.]+)"[^>]*>/g,
      ),
    ];
    assert.equal(scenes.length, EXPECTED_SCENES.length);
    let cursor = 0;
    scenes.forEach((match, index) => {
      const [full, id, cls, startRaw, durationRaw] = match;
      const [expectedId, expectedStart, expectedEnd] = EXPECTED_SCENES[index];
      assert.equal(id, expectedId);
      assert.match(cls, /\bclip\b/);
      assert.match(cls, /\bscene\b/);
      assert.ok(attr(full, "data-track-index") === "0");
      const start = Number(startRaw);
      const end = start + Number(durationRaw);
      assert.equal(start, expectedStart);
      assert.equal(end, expectedEnd);
      assert.equal(start, cursor, `${layout}: no gap/overlap before ${id}`);
      cursor = end;
    });
    assert.equal(cursor, 90);
    // Root-level timing attributes: 8 scenes + audio + root = 10 data-start attributes.
    assert.equal((html.match(/\bdata-start="/g) || []).length, 10);
    assert.ok(html.includes('id="hud-progress-fill"'));
  }
});

test("each beat has its unique whale line, contextual prop and sender", () => {
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    assert.equal(new Set(WHALE_LINES).size, 8);
    for (const line of WHALE_LINES) {
      assert.equal(html.split(line).length - 1, 1, `${layout}: line used exactly once: ${line}`);
    }
    const lines = [
      ...html.matchAll(
        /<p class="whale-line" data-from="([\d.]+)" data-to="([\d.]+)">([^<]+)<\/p>/g,
      ),
    ];
    assert.equal(lines.length, 8);
    lines.forEach((match, i) => {
      assert.equal(Number(match[1]), WHALE_WINDOWS[i][0]);
      assert.equal(Number(match[2]), WHALE_WINDOWS[i][1]);
      assert.equal(match[3], WHALE_LINES[i]);
    });
    assert.equal(
      (html.match(/<span class="whale-sender">ballenita azul<\/span>/g) || []).length,
      1,
    );
    const stage = html.slice(
      html.indexOf('<div class="whale-stage">'),
      html.indexOf('<div class="whale-copy">'),
    );
    for (const prop of [
      "whale-detective.svg",
      "prop-loupe.svg",
      "prop-keyboard.svg",
      "prop-backpack.svg",
      "prop-book.svg",
      "whale-crowd.svg",
      "prop-phone.svg",
      "prop-celebration.svg",
    ]) {
      assert.ok(stage.includes(`assets/art/${prop}`), `${layout}: pose uses ${prop}`);
    }
    assert.equal((stage.match(/class="whale-pose"/g) || []).length, 8);
  }
});

test("HUD progress, world banner, points, coins and hearts only increase", () => {
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    const worlds = [
      ...html.matchAll(/<span class="hud-world" data-at="([\d.]+)">([^<]+)<\/span>/g),
    ];
    assert.deepEqual(
      worlds.map((m) => Number(m[1])),
      [0, 5, 17, 29, 43, 53, 63, 80],
    );
    assert.ok(worlds[0][2].includes("PRESS START"));
    assert.ok(worlds[7][2].includes("LEVEL CLEAR"));
    assert.ok(
      html.includes("AJUSTES") && html.includes("COMUNIDADES") && html.includes("LLAMADAS"),
    );

    const pointsBlock = html.slice(
      html.indexOf('<div class="stat stat-points">'),
      html.indexOf('<div class="stat stat-coins">'),
    );
    const points = [...pointsBlock.matchAll(/data-at="([\d.]+)">(\d+)<\/span>/g)];
    assert.ok(points.length >= 8);
    points.forEach((m, i) => {
      if (i > 0) {
        assert.ok(Number(m[1]) > Number(points[i - 1][1]));
        assert.ok(Number(m[2]) > Number(points[i - 1][2]), "points rise monotonically");
      }
    });
    assert.equal(points[points.length - 1][2], "015200");

    const coinsBlock = html.slice(
      html.indexOf('<div class="stat stat-coins">'),
      html.indexOf('<div class="stat stat-hearts">'),
    );
    const coins = [...coinsBlock.matchAll(/data-at="([\d.]+)">×(\d+)<\/span>/g)];
    assert.ok(coins.length >= 8);
    coins.forEach((m, i) => {
      if (i > 0) {
        assert.ok(Number(m[1]) > Number(coins[i - 1][1]));
        assert.ok(Number(m[2]) > Number(coins[i - 1][2]), "coins rise monotonically");
      }
    });
    assert.equal(coins[coins.length - 1][2], "42");

    const hearts = [...html.matchAll(/<img class="heart-fill" data-at="([\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );
    assert.equal(hearts.length, 6);
    hearts.forEach((at, i) => {
      if (i > 0) assert.ok(at > hearts[i - 1]);
    });
    assert.ok(hearts[5] < 80, "sixth heart unlocks before LEVEL CLEAR");
  }

  assert.match(FILM_JS, /#hud-progress-fill/);
  assert.match(FILM_JS, /scaleX:\s*1,\s*duration:\s*DURATION/);
  assert.match(FILM_JS, /var DURATION = 90;/);
});

test("all required A-F content and ending copy are present with real captures", () => {
  const requiredDesktop = [
    // A settings
    "settings-appearance-light",
    "settings-appearance-backgrounds-light",
    "settings-account-light",
    "settings-security-light",
    "settings-backup-codes-light",
    "settings-devices-light",
    "settings-storage-light",
    "settings-privacy-light",
    "settings-notifications-light",
    // B chats
    "chats-list-light",
    "chats-filter-favorites-light",
    "chats-filter-unread-light",
    "chats-filter-groups-light",
    "chats-filter-archived-light",
    "chats-filter-muted-light",
    "chats-filter-blocked-light",
    "chat-family-light",
    "avatar-viewer-family-light",
    "avatar-viewer-exjefe-light",
    "new-chat-dialog-light",
    "group-members-family-light",
    // C attachments
    "attachments-image-light",
    "attachments-audio-light",
    "attachments-video-light",
    "attachments-files-light",
    "chat-family-dark",
    // D novedades
    "novedades-dark",
    "story-viewer-dark",
    "story-creator-dark",
    "novedades-explore-dark",
    "create-channel-modal-dark",
    "channel-view-dark",
    // E comunidades
    "communities-list-dark",
    "community-general-dark",
    "community-avisos-dark",
    // F llamadas
    "calls-log-dark",
    "calls-missed-dark",
    "new-call-picker-dark",
    "call-community-voice-dark",
    "call-family-video-dark",
  ];
  const tvShots = new Set([
    "communities-list-dark",
    "community-general-dark",
    "community-avisos-dark",
    "call-family-video-dark",
  ]);
  const requiredPhrases = [
    "PRESS START",
    "SILVERCHAT",
    "16-BIT",
    "MODO COOPERATIVO",
    "La partida que se juega en familia.",
    "AJUSTES",
    "CHATS",
    "ADJUNTOS",
    "NOVEDADES",
    "COMUNIDADES",
    "LLAMADAS",
    "LEVEL CLEAR",
    "La sala de mandos",
    "La central de mensajes",
    "La mochila",
    "El teatro de las historias",
    "La plaza",
    "La fiesta",
    "¿CONTINUAR?",
    "Claro · Oscuro · Sistema",
    "6 acentos de color",
    "Español / English",
    "Fondos de chat con GIFs",
    "Cuenta y perfil",
    "2FA y códigos de respaldo",
    "Dispositivos activos",
    "Almacenamiento: uso real",
    "Gestión: próximamente",
    "Privacidad y E2EE",
    "Notificaciones",
    "Cifrado de extremo a extremo",
    "Estados: fijado, favorito, borrador",
    "No leído, silenciado, archivado",
    "Bloqueado: ex-jefe",
    "7 filtros en combo",
    "FILTRO · Todos",
    "FILTRO · Favoritos",
    "FILTRO · No leídos",
    "FILTRO · Grupos",
    "FILTRO · Archivados",
    "FILTRO · Silenciados",
    "FILTRO · Bloqueados",
    "Familia · foto real",
    "Todos con foto real o ilustrada",
    "Visor de foto de perfil",
    "ex-jefe: cerdito capitalista",
    "Nuevo chat / grupo / canal",
    "Mensaje a ti mismo",
    "Imagen",
    "Llamada y videollamada",
    "Nota de voz · 00:14",
    "Vídeo",
    "TXT",
    "PDF",
    "DOCX",
    "XLSX",
    "MODO NOCHE: claro → oscuro",
    "crossfade claro → oscuro en la misma pantalla",
    "Ver historias",
    "Añadir historia",
    "Canales seguidos",
    "Descubrir canales",
    "Explorar canales",
    "Crear canal",
    "Publicar en canal",
    "Vecinos del barrio",
    "Planes del finde",
    "Lista de chats a la izquierda",
    "Chat dentro a la derecha",
    "General: cotilleo del barrio",
    "Avisos: solo admins y creadores",
    "Multitud de ballenas",
    "Registro: saliente y entrante",
    "Contestada y perdida",
    "Nueva llamada: elige contacto",
    "Voz: Peña del barrio · 4",
    "Videollamada familiar · 7/7",
    "Jordi · Angii · Ada",
    "Eduardo · Gibran",
    "Yolanda · Corina",
    "7/7 en llamada",
    "EN LLAMADA",
    "¡NIVEL COMPLETADO!",
    "6/6",
    "7/7",
    "015200",
    "×42",
    "Independiente por diseño.",
    "Privacidad primero. Cariño siempre.",
    "Hecho en casa, para los nuestros.",
    "SÍ",
    "NO",
  ];

  for (const [layout, _meta] of Object.entries(COMPOSITIONS)) {
    const html = read(layout);
    const text = visibleText(html);
    for (const phrase of requiredPhrases) {
      assert.ok(text.includes(phrase), `${layout}: missing copy "${phrase}"`);
    }
    assert.ok(html.includes("assets/ui/derived/e2ee-notice.png"));
    for (const name of requiredDesktop) {
      if (layout === "vertical" && !tvShots.has(name)) {
        assert.ok(
          html.includes(`assets/ui/mobile/${name}.png`),
          `vertical uses mobile capture ${name}`,
        );
      } else {
        assert.ok(
          html.includes(`assets/ui/desktop/${name}.png`),
          `${layout} uses desktop capture ${name}`,
        );
      }
    }
    for (const name of ["Jordi", "Angii", "Ada", "Eduardo", "Gibran", "Yolanda", "Corina"]) {
      assert.ok(text.includes(name), `${layout}: family member ${name} present`);
    }
    // Light UI first, dark UI only after the MODO NOCHE crossfade.
    const sceneW3 = html.slice(html.indexOf('id="scene-w3"'), html.indexOf('id="scene-w4"'));
    assert.ok(sceneW3.includes("attachments-image-light.png"));
    assert.ok(sceneW3.includes("chat-family-dark.png"));
    assert.ok(sceneW3.includes('data-fade="cross"'));
    assert.ok(!sceneW3.includes("attachments-image-dark.png"));
    const darkBefore = html.slice(html.indexOf('id="scene-w1"'), html.indexOf('id="scene-w3"'));
    assert.ok(!darkBefore.includes("-dark.png"), `${layout}: first half uses light captures`);
    assert.ok(FILM_JS.includes("#sky-night") && FILM_JS.includes("41.3"));
  }
  assert.ok(
    !read("horizontal").includes("assets/ui/mobile/"),
    "horizontal uses desktop captures only",
  );
});

test("no forbidden copy, accusations or placeholders", () => {
  const forbidden = [
    /\bMeta\b/i,
    /WhatsApp/i,
    /Telegram/i,
    /Facebook/i,
    /Instagram/i,
    /Twitter/i,
    /Zuckerberg/i,
    /TikTok/i,
    /lorem ipsum/i,
    /\bTODO\b/,
    /\bTBD\b/,
    /\bFIXME\b/,
    /\bplaceholder\b/i,
    /\bexample\.(com|test|org|net)\b/i,
    /\{\{|\}\}/,
    /\bundefined\b/,
    /\bNaN\b/,
    /\bcoming soon\b/i,
  ];
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    const copy = `${visibleText(html)} ${bodyAttributes(html)}`;
    for (const pattern of forbidden) {
      assert.ok(!pattern.test(copy), `${layout}: forbidden copy matches ${pattern}`);
    }
  }
});

test("render contract: deterministic, no timers/random/fetch/infinite loops or unsafe tweens", () => {
  const sources = [read("horizontal"), read("vertical"), FILM_JS, FILM_CSS].join("\n");
  for (const pattern of [
    /Math\.random/,
    /Date\.now/,
    /new Date\b/,
    /performance\.now/,
    /setInterval/,
    /setTimeout/,
    /requestAnimationFrame/,
    /\bfetch\s*\(/,
    /XMLHttpRequest/,
    /repeat\s*:\s*-1/,
    /autoAlpha/,
    /@keyframes/i,
    /animation\s*:/i,
    /transition\s*:/i,
    /\binfinite\b/i,
    /tl\.from\s*\(/,
    /gsap\.from\s*\(/,
    /\.play\s*\(/,
  ]) {
    assert.ok(!pattern.test(sources), `determinism/contract violation: ${pattern}`);
  }
  // animate transforms/opacity, never left/top/width/height tweens in the timeline script.
  assert.ok(
    !/tl\.(fromTo|to|set)\([^)]*\{[^}]*(?:\b(?:left|top|width|height)\s*:)/.test(FILM_JS),
    "no layout-property tweens",
  );
  assert.ok(FILM_JS.includes("paused: true"));
  assert.ok(FILM_JS.includes("window.__timelines[config.id] = tl"));
  assert.ok(FILM_JS.includes("immediateRender: false"));
  assert.ok(FILM_JS.includes("fromTo"));
  assert.ok(!/repeat\s*:/.test(FILM_JS), "no repeat property (infinite or otherwise)");
  assert.ok(!/@font-face[\s\S]*https?:/i.test(FILM_CSS), "local fonts only");
  for (const layout of Object.keys(COMPOSITIONS)) {
    assert.ok(!/https?:\/\//i.test(read(layout)), `${layout}: no remote URLs`);
  }
  // No CSS transform declarations on elements GSAP transforms (bar, progress fill, chips, shots, etc.).
  const transformBlocks = [
    ...FILM_CSS.matchAll(
      /\.(t-bar|t-word|hud-progress-fill|chip|pop|shot|rail-item|whale-line|whale-pose|whale-float|bg-star|bg-cloud|amb|stat-val|heart-fill)\s*\{([^}]*)\}/g,
    ),
  ];
  for (const [, name, body] of transformBlocks) {
    assert.ok(!/\btransform\s*:/.test(body), `.${name} must not declare CSS transform`);
    assert.ok(!/\btransition\s*:/.test(body), `.${name} must not declare CSS transition`);
  }
});

test("every local asset referenced by the compositions and stylesheet exists and is valid", () => {
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    const paths = new Set();
    for (const match of html.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)) paths.add(match[1]);
    assert.ok(paths.size > 20);
    for (const rel of paths) {
      const abs = path.join(root, rel);
      assert.ok(fs.existsSync(abs), `${layout}: missing ${rel}`);
      assert.ok(fs.statSync(abs).size > 0, `${layout}: empty ${rel}`);
      if (rel.endsWith(".png")) {
        const buf = fs.readFileSync(abs);
        assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${rel} is a PNG`);
        assert.ok(buf.readUInt32BE(16) > 0 && buf.readUInt32BE(20) > 0, `${rel} has dimensions`);
      }
    }
  }
  for (const match of FILM_CSS.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const rel = match[1];
    assert.ok(rel.startsWith("../fonts/"), `local font url only: ${rel}`);
    const abs = path.resolve(root, "assets", "css", rel);
    assert.ok(fs.existsSync(abs), `missing css asset ${rel}`);
  }
});

test("soundtrack master is a 90 s MP3 with audio", () => {
  const mp3 = path.join(root, "assets", "audio", "soundtrack-90s.mp3");
  assert.ok(fs.existsSync(mp3));
  const probe = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-show_entries",
      "stream=codec_name,channels",
      "-of",
      "json",
      mp3,
    ],
    {
      encoding: "utf8",
    },
  );
  assert.equal(probe.status, 0, probe.stderr);
  const data = JSON.parse(probe.stdout);
  assert.equal(data.streams[0].codec_name, "mp3");
  assert.equal(data.streams[0].channels, 2);
  assert.ok(Math.abs(Number(data.format.duration) - 90) < 0.1, `duration=${data.format.duration}`);
  const source = path.join(root, "assets", "audio", "pixabay-source.mp3");
  assert.ok(fs.existsSync(source));
  assert.ok(fs.statSync(source).size > 100000);
});

test("captures and seed data use real or illustrated avatars only (no initials)", () => {
  const { db, MESSAGE_IDS } = createDb();
  const usedProfiles = db.profiles.filter((p) => p.avatar_url);
  assert.ok(usedProfiles.length >= 18);
  for (const profile of db.profiles) {
    assert.ok(profile.avatar_url, `profile ${profile.display_name} has an avatar image`);
    assert.ok(AVATAR_FILES[profile.avatar_url], `profile ${profile.display_name} avatar mapped`);
    assert.ok(!/^[A-ZÁÉÍÓÚÑ]$/.test(profile.avatar_url), "avatar is never a single initial");
  }
  for (const key of Object.keys(AVATAR_FILES)) {
    const rel = path.join(root, "assets", AVATAR_FILES[key]);
    assert.ok(fs.existsSync(rel), `avatar asset exists: ${AVATAR_FILES[key]}`);
    assert.ok(fs.statSync(rel).size > 1000);
  }
  for (const chat of db.chats) {
    if (chat.avatar_url) {
      assert.ok(
        AVATAR_FILES[chat.avatar_url],
        `chat ${chat.name} avatar mapped: ${chat.avatar_url}`,
      );
    }
  }
  const familyChat = db.chats.find((c) => c.id === IDS.fam);
  assert.equal(familyChat.name, "Familia");
  assert.equal(familyChat.avatar_url, "familia.jpg");
  assert.equal(AVATAR_FILES["familia.jpg"], "source/familia.jpg");
  assert.equal(MEDIA_FILES["familia/foto-familia.jpg"], "source/familia.jpg");

  const exJefe = db.profiles.find((p) => p.display_name === "ex-jefe");
  assert.equal(exJefe.avatar_url, "avatar-ex-jefe.png");
  assert.equal(AVATAR_FILES["avatar-ex-jefe.png"], "art/avatar-ex-jefe.png");
  assert.ok(
    !AVATAR_FILES["avatar-ex-jefe.png"].startsWith("source/"),
    "ex-jefe is an illustration, not a real photo",
  );
  const corina = db.profiles.find((p) => p.display_name === "Corina");
  assert.equal(AVATAR_FILES[corina.avatar_url], "art/avatar-corina.png");
  const familyScenes = db.chats.filter((c) => c.id === IDS.fam);
  assert.equal(familyScenes.length, 1);
  assert.ok(
    MESSAGE_IDS.fam5 && MESSAGE_IDS.fam6 && MESSAGE_IDS.famTxt && MESSAGE_IDS.famVideo,
    "family attachment anchors exist",
  );

  // No stale failed captures; all referenced captures are sizeable PNGs.
  const uiDir = path.join(root, "assets", "ui");
  const walk = (dir) =>
    fs
      .readdirSync(dir, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const pngs = walk(uiDir).filter((f) => f.endsWith(".png"));
  assert.ok(pngs.length >= 90, `captures present: ${pngs.length}`);
  for (const file of pngs) {
    assert.ok(!path.basename(file).startsWith("_failed"), `no failed capture: ${file}`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${file} is PNG`);
    assert.ok(buf.length > 20000, `${file} is not blank`);
  }
});

test("Familia uses exactly the supplied family photo (SHA-256 provenance)", () => {
  const original = path.join(
    process.env.LOCALAPPDATA ?? "",
    "Temp",
    "opencode",
    "silverchat-src",
    "familia.jpg",
  );
  const copied = path.join(root, "assets", "source", "familia.jpg");
  const hash = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const expected = "c4289cbacd642f159f7ce3b2e16352e8aa62c26101630d2166ce7d7fb4dc07a3";
  assert.equal(hash(copied), expected);
  if (fs.existsSync(original)) {
    assert.equal(
      hash(original),
      expected,
      "extracted original and shipped capture source match byte-for-byte",
    );
  }
  // The family captures that show the family photo exist and are non-trivial.
  for (const name of [
    "avatar-viewer-family-light",
    "chat-family-light",
    "chat-family-dark",
    "attachments-image-light",
  ]) {
    for (const dir of ["desktop", "mobile"]) {
      const file = path.join(root, "assets", "ui", dir, `${name}.png`);
      assert.ok(fs.existsSync(file), `family capture ${dir}/${name}.png exists`);
      assert.ok(fs.statSync(file).size > 60000);
    }
  }
});

test("storage beat shows real used space while management is labelled próximamente", () => {
  for (const layout of Object.keys(COMPOSITIONS)) {
    const html = read(layout);
    const text = visibleText(html);
    assert.ok(html.includes("settings-storage-light"));
    assert.ok(text.includes("Almacenamiento: uso real"));
    assert.ok(text.includes("Gestión: próximamente"));
    assert.ok(text.includes("ALMACENAMIENTO · uso real · Gestión: próximamente"));
  }
  // Real capture pixels/copy (kept from the captured app screen).
  const desktop = path.join(root, "assets", "ui", "desktop", "settings-storage-light.png");
  assert.ok(fs.statSync(desktop).size > 150000);
});
