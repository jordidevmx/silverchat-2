// Builds one shot sub-composition (HTML) for a format and shot descriptor.
import { LEVELS } from "./film-data.mjs";
import {
  LAYOUT, fontCss, mulberry32, shuffle, themeStyle, camPlacement, capturePath, shotId, esc,
} from "./film-html.mjs";

const INK = "#05070C";
const CONFETTI = ["#FFD23F", "#FF4D8D", "#38BDF8", "#3DFF8B", "#8B5CF6", "#FFFFFF", "#FF8A3D"];

function starsMarkup(fmt, rng, count) {
  const L = LAYOUT[fmt];
  const colors = ["#FFFFFF", "#C9D8FF", "var(--acc)", "var(--acc2)"];
  let html = "";
  for (let i = 0; i < count; i++) {
    const size = [4, 6, 8, 10][Math.floor(rng() * 4)];
    const x = Math.floor(rng() * (L.W - size));
    const y = Math.floor(rng() * (L.floorTop - 40));
    const col = colors[Math.floor(rng() * colors.length)];
    const tw = i < 5 ? " tw" : "";
    const o = (0.35 + rng() * 0.45).toFixed(2);
    html += `<i class="st${tw}" style="left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${col};--o:${o}"></i>`;
  }
  return html;
}

function decosFor(fmt, shot) {
  const L = LAYOUT[fmt];
  const rng = mulberry32(7919 * shot.n + (fmt === "h" ? 4441 : 13));
  const pools = fmt === "v"
    ? { left: [0, 1, 2, 3], right: [4, 5, 6, 7], extra: [8] }
    : { left: [0, 1, 2], right: [3, 4, 5], extra: [6, 7] };
  const pick = shuffle(pools.left, rng).slice(0, 2).concat(shuffle(pools.right, rng).slice(0, 2));
  if (rng() < 0.6) pick.push(pools.extra[0]);
  const icons = shot.icons || LEVELS[shot.sec - 1].icons;
  const out = [];
  pick.forEach((slotIdx, i) => {
    const slot = L.decoSlots[slotIdx];
    const icon = icons[i % icons.length];
    const s = slot.s;
    out.push({ x: slot.x, y: slot.y, s, icon });
  });
  return out;
}

function wipesMarkup(fmt) {
  const L = LAYOUT[fmt];
  const w = Math.ceil(L.W / 6) + 1;
  let html = "";
  for (let i = 0; i < 6; i++) {
    const bg = i % 2 === 0 ? "var(--acc)" : "var(--acc2)";
    html += `<i class="wipe" style="left:${i * (L.W / 6)}px;width:${w}px;background-color:${bg}"></i>`;
  }
  return html;
}

const WIPE_ANIM = `tl.fromTo(".wipe", { yPercent: 0, opacity: 1 }, { yPercent: -104, duration: 0.2, ease: "steps(3)", stagger: 0.018 }, 0);tl.fromTo(".wipe", { opacity: 1 }, { opacity: 0, duration: 0.02, ease: "steps(1)", stagger: 0.018, immediateRender: false }, 0.2);`;

function cabinetMarkup(fmt, shot, L, place) {
  const cab = L.cab;
  const sc = L.screen;
  const bz = L.bezel;
  const panelIcons = [
    shot.icons?.[0] || LEVELS[shot.sec - 1].icons[0],
    shot.icons?.[1] || LEVELS[shot.sec - 1].icons[1],
    shot.icons?.[2] || LEVELS[shot.sec - 1].icons[2],
    shot.icons?.[3] || LEVELS[shot.sec - 1].icons[3],
  ];
  return `
    <div class="cab" id="cab">
      <div class="marquee">
        <img class="ms" src="assets/sprites/icon-star.svg" alt="">
        <span class="mtxt" data-layout-ignore>SILVERCHAT</span>
        <img class="ms" src="assets/sprites/icon-star.svg" alt="">
      </div>
      <div class="bezel"></div>
      <div class="panel lp">
        <img src="assets/sprites/${panelIcons[0]}.svg" alt="">
        <img src="assets/sprites/${panelIcons[1]}.svg" alt="">
        <img src="assets/sprites/${panelIcons[0]}.svg" alt="">
      </div>
      <div class="screen">
        <div class="cam" id="cam">
          <img src="${capturePath(fmt, shot.cap)}" alt="">
        </div>
        <div class="glare"></div>
        <div class="scan"></div>
        <div class="flash" id="flash"></div>
      </div>
      <div class="panel rp">
        <img src="assets/sprites/${panelIcons[2]}.svg" alt="">
        <img src="assets/sprites/${panelIcons[3]}.svg" alt="">
        <img src="assets/sprites/${panelIcons[2]}.svg" alt="">
      </div>
      <div class="deck">
        <i class="dbtn db1"></i>
        <i class="dbtn db2"></i>
        <b class="d1up" data-layout-ignore>1UP</b>
        <i class="dbtn db3"></i>
        <i class="dslot"></i>
      </div>
    </div>`;
}

function cabinetCss(fmt, L, place) {
  const cab = L.cab;
  const sc = L.screen;
  const bz = L.bezel;
  const v = fmt === "v";
  return `
    .cab { position: absolute; left: ${cab.x}px; top: ${cab.y}px; width: ${cab.w}px; height: ${cab.h}px; background: var(--cab); box-shadow: inset 0 0 0 6px ${INK}, 10px 10px 0 ${INK}; z-index: 5; }
    .marquee { position: absolute; left: 0; top: 0; width: 100%; height: ${L.marqueeH}px; background: var(--mk1); box-shadow: inset 0 0 0 6px ${INK}, inset 0 8px 0 var(--mk2); display: flex; align-items: center; justify-content: center; gap: ${v ? 20 : 18}px; z-index: 3; }
    .marquee .mtxt { font-family: "Press Start 2P", monospace; font-size: 28px; line-height: 1; color: var(--acc2); text-shadow: 3px 3px 0 ${INK}; letter-spacing: 2px; white-space: nowrap; }
    .marquee .ms { width: ${v ? 24 : 22}px; height: auto; image-rendering: pixelated; display: block; }
    .bezel { position: absolute; left: ${bz.x - cab.x}px; top: ${bz.y - cab.y}px; width: ${bz.w}px; height: ${bz.h}px; background: #0B1230; box-shadow: inset 0 0 0 6px ${INK}, inset 0 0 0 10px var(--cabD); z-index: 1; }
    .screen { position: absolute; left: ${sc.x - cab.x}px; top: ${sc.y - cab.y}px; width: ${sc.w}px; height: ${sc.h}px; background: #000; overflow: hidden; box-shadow: 0 0 0 4px ${INK}; z-index: 2; }
    .screen .cam { position: absolute; left: 50%; top: 50%; width: ${place.baseW}px; height: ${place.baseH}px; margin-left: ${-place.baseW / 2}px; margin-top: ${-place.baseH / 2}px; }
    .screen .cam img { display: block; width: 100%; height: 100%; }
    .screen .scan { position: absolute; inset: 0; background: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.26) 0 2px, transparent 2px 4px); z-index: 4; pointer-events: none; }
    .screen .glare { position: absolute; inset: 0; background: linear-gradient(118deg, rgba(255, 255, 255, 0.1) 0 16%, transparent 16% 100%); z-index: 3; pointer-events: none; }
    .screen .flash { position: absolute; inset: 0; background: #fff; opacity: 0; z-index: 5; pointer-events: none; }
    .panel { position: absolute; top: ${v ? 72 : 68}px; height: ${v ? 892 : 606}px; width: ${v ? 96 : 47}px; display: flex; flex-direction: column; align-items: center; justify-content: space-evenly; background: var(--cabD); box-shadow: inset 0 0 0 4px ${INK}; z-index: 2; }
    .panel.lp { left: 0; }
    .panel.rp { right: 0; }
    .panel img { width: ${v ? 42 : 30}px; height: auto; image-rendering: pixelated; display: block; }
    .deck { position: absolute; left: 0; top: ${L.deck.top}px; width: 100%; height: ${L.deck.h}px; background: var(--cab); box-shadow: inset 0 0 0 4px ${INK}; display: flex; align-items: center; gap: ${v ? 14 : 22}px; padding-left: ${v ? 26 : 40}px; z-index: 2; }
    .dbtn { width: ${v ? 28 : 44}px; height: ${v ? 28 : 44}px; border-radius: 50%; box-shadow: inset 0 0 0 4px ${INK}; display: block; }
    .db1 { background: #FF3B5C; }
    .db2 { background: #FFD23F; }
    .db3 { background: #3DFF8B; }
    .dslot { width: ${v ? 40 : 64}px; height: ${v ? 14 : 22}px; background: ${INK}; box-shadow: inset 0 0 0 3px #1B2A55; display: block; }
    .d1up { font-family: "Press Start 2P", monospace; font-size: ${v ? 16 : 22}px; color: var(--acc2); text-shadow: 2px 2px 0 ${INK}; }`;
}

function baseCss(fmt, L) {
  const fs = fmt === "v" ? 36 : 28;
  const fe = fmt === "v" ? 12 : 10;
  return `
    #root { position: absolute; inset: 0; overflow: hidden; background: var(--sky1); font-family: "Pixelify Sans", sans-serif; }
    .bg { position: absolute; inset: 0; background: linear-gradient(180deg, var(--sky1) 0%, var(--sky2) 60%, var(--sky1) 100%); }
    .dither { position: absolute; inset: 0; background-image: linear-gradient(45deg, rgba(255, 255, 255, 0.035) 25%, transparent 25%, transparent 75%, rgba(255, 255, 255, 0.035) 75%), linear-gradient(45deg, rgba(0, 0, 0, 0.07) 25%, transparent 25%, transparent 75%, rgba(0, 0, 0, 0.07) 75%); background-size: 8px 8px; background-position: 0 0, 4px 4px; z-index: 0; }
    .st { position: absolute; z-index: 1; opacity: var(--o, 0.5); }
    .floor { position: absolute; left: 0; right: 0; top: ${L.floorTop}px; bottom: 0; background: repeating-linear-gradient(0deg, var(--fl1) 0 ${fs}px, var(--fl2) ${fs}px ${fs * 2}px); z-index: 0; }
    .floor-edge { position: absolute; left: 0; right: 0; top: ${L.floorTop}px; height: ${fe}px; background: repeating-linear-gradient(90deg, var(--acc) 0 24px, var(--fl2) 24px 48px); z-index: 1; }
    .deco { position: absolute; z-index: 4; image-rendering: pixelated; display: block; }
    .wipe { position: absolute; top: 0; height: 100%; z-index: 40; background-image: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.16) 0 16px, transparent 16px 32px); }`;
}

export function buildShot(fmt, shot) {
  const L = LAYOUT[fmt];
  const lvl = LEVELS[shot.sec - 1];
  const theme = lvl.theme;
  const id = shotId(fmt, shot.n);
  if (shot.stage) return buildStageShot(fmt, shot, L, theme, id);

  const place = camPlacement(fmt, shot.camV && fmt === "v" ? shot.camV : shot.camH);
  const rng = mulberry32(4001 * shot.n + 17);
  const decos = decosFor(fmt, shot);
  const stars = starsMarkup(fmt, rng, vidCount(fmt, 18));
  const steps = shot.dur <= 1.5 ? 9 : shot.dur <= 2 ? 12 : 14;

  const decoHtml = decos
    .map((d, i) => `<img class="deco" id="d${i}" src="assets/sprites/${d.icon}.svg" alt="" style="left:${d.x}px;top:${d.y}px;width:${d.s}px">`)
    .join("\n      ");

  const decoTweens = decos
    .map((d, i) => {
      const amp = 12 + (i % 2) * 8;
      const rot = (i % 2 ? 1 : -1) * (6 + (i % 3) * 3);
      const half = Math.max(0.3, Math.round((shot.dur / 2 - 0.02 * i) * 100) / 100);
      return `tl.fromTo("#d${i}", { y: 0, rotation: 0 }, { y: -${amp}, rotation: ${rot}, duration: ${half}, ease: "steps(3)", repeat: 1, yoyo: true }, ${(0.03 * i).toFixed(2)});`;
    })
    .join("\n    ");

  const css = `
    ${baseCss(fmt, L)}
    ${cabinetCss(fmt, L, place)}
  `;

  const body = `
    <div class="bg"></div>
    <div class="dither"></div>
    <div class="stars">${stars}</div>
    <div class="floor"></div>
    <div class="floor-edge"></div>
    ${decoHtml}
    ${cabinetMarkup(fmt, shot, L, place)}
    ${wipesMarkup(fmt)}`;

  const script = `
    (function () {
      const tl = gsap.timeline({ paused: true });
      ${WIPE_ANIM}
      tl.fromTo("#cab", { x: 12 }, { x: 0, duration: 0.2, ease: "steps(4)" }, 0);
      tl.fromTo("#flash", { opacity: 0.85 }, { opacity: 0, duration: 0.14, ease: "steps(3)" }, 0);
      tl.fromTo("#cam", { x: ${place.from.x}, y: ${place.from.y}, scale: ${place.from.scale} }, { x: ${place.to.x}, y: ${place.to.y}, scale: ${place.to.scale}, duration: ${shot.dur}, ease: "steps(${steps})" }, 0);
      ${decoTweens}
      gsap.utils.toArray(".tw").forEach((el, i) => {
        tl.fromTo(el, { opacity: 0.2 }, { opacity: 0.95, duration: 0.45, ease: "steps(2)", repeat: 3, yoyo: true, immediateRender: false }, 0.06 * i);
      });
      window.__timelines["${id}"] = tl;
      tl.seek(0);
    })();`;

  return `<template>
  <style>
    ${fontCss()}
    ${css}
  </style>
  <div id="root" data-composition-id="${id}" style="${themeStyle(theme)}">
    ${body}
  </div>
  <script>${script}</script>
</template>
`;
}

function vidCount(fmt, base) {
  return fmt === "v" ? base : base - 4;
}

const STAGE_BIG = {
  v: {
    partyA: [
      { icon: "icon-trophy", x: 380, y: 1010, s: 320, r: -6 },
      { icon: "icon-crown", x: 478, y: 902, s: 124, r: 8 },
      { icon: "icon-firework", x: 40, y: 1110, s: 150, r: -10 },
      { icon: "icon-firework", x: 890, y: 1110, s: 150, r: 10 },
      { icon: "icon-star", x: 110, y: 720, s: 110, r: -8 },
      { icon: "icon-star", x: 860, y: 740, s: 110, r: 8 },
    ],
    partyB: [
      { icon: "icon-crown", x: 390, y: 1030, s: 300, r: -5 },
      { icon: "icon-trophy", x: 110, y: 760, s: 140, r: 8 },
      { icon: "icon-trophy", x: 830, y: 760, s: 140, r: -8 },
      { icon: "icon-firework", x: 40, y: 1180, s: 150, r: -10 },
      { icon: "icon-firework", x: 890, y: 1180, s: 150, r: 10 },
      { icon: "icon-star", x: 110, y: 720, s: 100, r: 8 },
      { icon: "icon-star", x: 870, y: 720, s: 100, r: -8 },
    ],
    card: [
      { icon: "icon-star", x: 70, y: 780, s: 88, r: -8 },
      { icon: "icon-cartridge", x: 944, y: 700, s: 88, r: 8 },
      { icon: "icon-trophy", x: 940, y: 940, s: 110, r: -6 },
    ],
    cardParty: [
      { icon: "icon-star", x: 70, y: 780, s: 88, r: -8 },
      { icon: "icon-cartridge", x: 944, y: 700, s: 88, r: 8 },
      { icon: "icon-trophy", x: 940, y: 940, s: 110, r: -6 },
      { icon: "icon-firework", x: 40, y: 1240, s: 130, r: 10 },
      { icon: "icon-firework", x: 910, y: 1240, s: 130, r: -10 },
    ],
    cardFinal: [
      { icon: "icon-star", x: 70, y: 780, s: 88, r: -8 },
      { icon: "icon-cartridge", x: 944, y: 700, s: 88, r: 8 },
      { icon: "icon-trophy", x: 940, y: 940, s: 110, r: -6 },
    ],
  },
  h: {
    partyA: [
      { icon: "icon-trophy", x: 810, y: 660, s: 300, r: -6 },
      { icon: "icon-crown", x: 898, y: 560, s: 124, r: 8 },
      { icon: "icon-firework", x: 30, y: 600, s: 140, r: -10 },
      { icon: "icon-firework", x: 1740, y: 580, s: 140, r: 10 },
      { icon: "icon-star", x: 600, y: 740, s: 100, r: -8 },
      { icon: "icon-star", x: 1230, y: 700, s: 100, r: 8 },
    ],
    partyB: [
      { icon: "icon-crown", x: 810, y: 640, s: 300, r: -5 },
      { icon: "icon-trophy", x: 560, y: 800, s: 130, r: 8 },
      { icon: "icon-trophy", x: 1230, y: 720, s: 130, r: -8 },
      { icon: "icon-firework", x: 30, y: 620, s: 140, r: -10 },
      { icon: "icon-firework", x: 1740, y: 600, s: 140, r: 10 },
      { icon: "icon-star", x: 480, y: 560, s: 92, r: 8 },
      { icon: "icon-star", x: 1340, y: 580, s: 92, r: -8 },
    ],
    card: [
      { icon: "icon-star", x: 480, y: 760, s: 90, r: -8 },
      { icon: "icon-cartridge", x: 1450, y: 600, s: 84, r: 8 },
      { icon: "icon-trophy", x: 1360, y: 760, s: 120, r: -6 },
    ],
    cardParty: [
      { icon: "icon-star", x: 480, y: 760, s: 90, r: -8 },
      { icon: "icon-cartridge", x: 1450, y: 600, s: 84, r: 8 },
      { icon: "icon-trophy", x: 1360, y: 760, s: 120, r: -6 },
      { icon: "icon-firework", x: 360, y: 820, s: 130, r: 10 },
      { icon: "icon-firework", x: 1460, y: 860, s: 130, r: -10 },
    ],
    cardFinal: [
      { icon: "icon-star", x: 480, y: 760, s: 90, r: -8 },
      { icon: "icon-cartridge", x: 1450, y: 600, s: 84, r: 8 },
      { icon: "icon-trophy", x: 1360, y: 760, s: 120, r: -6 },
    ],
  },
};

function buildStageShot(fmt, shot, L, theme, id) {
  const stage = shot.stage;
  const rng = mulberry32(9001 * shot.n + (fmt === "h" ? 777 : 31));
  const isParty = stage === "partyA" || stage === "partyB";
  const cfCount = fmt === "v"
    ? { partyA: 30, partyB: 26, card: 12, cardParty: 22, cardFinal: 10 }[stage]
    : { partyA: 22, partyB: 20, card: 10, cardParty: 16, cardFinal: 8 }[stage];
  const rayOpacity = isParty ? 0.26 : stage === "cardParty" ? 0.1 : 0.08;
  const rayDir = shot.n % 2 === 0 ? -1 : 1;
  const stars = starsMarkup(fmt, rng, fmt === "v" ? 22 : 16);
  const bigs = STAGE_BIG[fmt][stage];

  const bigHtml = bigs
    .map((b, i) => `<img class="big" id="big${i}" data-r="${b.r}" src="assets/sprites/${b.icon}.svg" alt="" style="left:${b.x}px;top:${b.y}px;width:${b.s}px">`)
    .join("\n    ");

  let cfHtml = "";
  for (let i = 0; i < cfCount; i++) {
    const w = 10 + Math.floor(rng() * 9);
    const h = 14 + Math.floor(rng() * 13);
    const x = Math.floor(rng() * (L.W - w));
    const y = Math.floor(-L.H * 0.42 + rng() * L.H * 0.92);
    const y1 = Math.round(L.H * (0.42 + rng() * 0.3));
    const x1 = Math.round((rng() - 0.5) * 180);
    const r0 = Math.floor(rng() * 240) - 120;
    const r1 = r0 + Math.floor(rng() * 520) + 120;
    const col = CONFETTI[Math.floor(rng() * CONFETTI.length)];
    cfHtml += `<i class="cf" data-layout-ignore data-y1="${y1}" data-x1="${x1}" data-r0="${r0}" data-r1="${r1}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${col}"></i>`;
  }

  const css = `
    ${baseCss(fmt, L)}
    .rays { position: absolute; left: 50%; top: 44%; width: 2300px; height: 2300px; margin-left: -1150px; margin-top: -1150px; background: repeating-conic-gradient(from 0deg at 50% 50%, var(--acc) 0deg 6deg, transparent 6deg 12deg); opacity: ${rayOpacity}; z-index: 0; }
    .big { position: absolute; z-index: 3; image-rendering: pixelated; display: block; opacity: 0; }
    .cf { position: absolute; z-index: 6; opacity: 0.95; }
    .dither { z-index: 1; }`;

  const body = `
    <div class="bg"></div>
    <div class="rays" id="rays"></div>
    <div class="dither"></div>
    <div class="stars">${stars}</div>
    <div class="floor"></div>
    <div class="floor-edge"></div>
    ${bigHtml}
    ${cfHtml}
    ${wipesMarkup(fmt)}`;

  const script = `
    (function () {
      const tl = gsap.timeline({ paused: true });
      ${WIPE_ANIM}
      tl.fromTo("#rays", { rotation: 0 }, { rotation: ${rayDir * (isParty ? 24 : 12)}, duration: ${shot.dur}, ease: "steps(6)" }, 0);
      gsap.utils.toArray(".big").forEach((el, i) => {
        const r = Number(el.dataset.r);
        tl.fromTo(el, { opacity: 0, scale: 0.4, rotation: r * 2 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.26, ease: "steps(4)", immediateRender: false }, ${(0.12 + 0.07).toFixed(2)} + i * 0.07);
      });
      gsap.utils.toArray(".cf").forEach((el) => {
        tl.fromTo(el, { y: 0, x: 0, rotation: Number(el.dataset.r0) }, { y: Number(el.dataset.y1), x: Number(el.dataset.x1), rotation: Number(el.dataset.r1), duration: ${shot.dur}, ease: "steps(10)" }, 0);
      });
      gsap.utils.toArray(".tw").forEach((el, i) => {
        tl.fromTo(el, { opacity: 0.2 }, { opacity: 0.95, duration: 0.3, ease: "steps(2)", repeat: 4, yoyo: true, immediateRender: false }, 0.05 * i);
      });
      window.__timelines["${id}"] = tl;
      tl.seek(0);
    })();`;

  return `<template>
  <style>
    ${fontCss()}
    ${css}
  </style>
  <div id="root" data-composition-id="${id}" style="${themeStyle(theme)}">
    ${body}
  </div>
  <script>${script}</script>
</template>
`;
}
