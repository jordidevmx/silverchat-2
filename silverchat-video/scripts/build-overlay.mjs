// Builds the 90 s overlay sub-composition: persistent HUD, copy phases, stamps,
// whale mascot with pose frames, speech bubbles, final card and black fade.
import { DURATION, LEVELS, PHASES, BUBBLES, FINAL, POSE_FRAMES, SHOTS } from "./film-data.mjs";
import {
  LAYOUT, SLOT_POS, OVERLAY_ID, fontCss, titleParts, stampFor, whaleMoves, bubbleDock, esc,
} from "./film-html.mjs";

const INK = "#05070C";
const NUM = (n) => String(Math.round(n * 1000) / 1000);
const dirOf = (slot) => (slot === "L" ? 1 : -1);

const HUD_BOX = {
  v: { left: 192, top: 44, w: 696, h: 136, barLeft: 284, barTop: 90, barW: 388, markW: 44, fillW: 382 },
  h: { left: 154, top: 26, w: 1612, h: 104, barLeft: 908, barTop: 38, barW: 680, markW: 46, fillW: 674 },
};

const STAMP_BG = { e6a: "#FFD23F", e6b: "#FFD23F", e6c: "#FFD23F", e6d: "#FFD23F", e9b: "#38BDF8", e10a: "#3DFF8B" };

function hudCss(fmt) {
  const v = fmt === "v";
  return `
    .hud { position: absolute; left: ${HUD_BOX[fmt].left}px; top: ${HUD_BOX[fmt].top}px; width: ${HUD_BOX[fmt].w}px; height: ${HUD_BOX[fmt].h}px; background: #0B1230; border: 4px solid ${INK}; box-shadow: 7px 7px 0 ${INK}; z-index: 80; }
    .hlogo { position: absolute; left: ${v ? 14 : 16}px; top: ${v ? 10 : 10}px; width: ${v ? 62 : 58}px; height: auto; display: block; image-rendering: pixelated; }
    .hinfo { position: absolute; left: ${v ? 88 : 90}px; top: ${v ? 10 : 12}px; width: ${v ? 380 : 330}px; height: ${v ? 56 : 58}px; }
    .hlvl { position: absolute; left: 0; top: 0; font-family: "Press Start 2P", monospace; font-size: ${v ? 15 : 15}px; line-height: 1; color: #FFD23F; text-shadow: 2px 2px 0 ${INK}; white-space: nowrap; }
    .hname { position: absolute; left: 0; top: ${v ? 24 : 24}px; font-family: "Pixelify Sans", sans-serif; font-weight: 700; font-size: ${v ? 28 : 30}px; line-height: 1.1; color: #FFFFFF; white-space: nowrap; }
    .hearts { position: absolute; left: ${v ? "auto" : 452}px; right: ${v ? 14 : "auto"}px; top: ${v ? 14 : 24}px; display: flex; gap: ${v ? 5 : 6}px; }
    .hearts img { width: ${v ? 30 : 32}px; height: auto; display: block; image-rendering: pixelated; }
    .hscore { position: absolute; left: ${v ? 14 : 596}px; top: ${v ? 86 : 38}px; width: ${v ? 170 : 196}px; font-family: "Press Start 2P", monospace; font-size: ${v ? 13 : 14}px; line-height: 1; color: #FFFFFF; text-shadow: 2px 2px 0 ${INK}; white-space: nowrap; }
    .hcoin { position: absolute; left: ${v ? 192 : 800}px; top: ${v ? 76 : 33}px; display: flex; align-items: center; gap: 4px; font-family: "Press Start 2P", monospace; font-size: ${v ? 13 : 14}px; line-height: 1; color: #FFD23F; text-shadow: 2px 2px 0 ${INK}; }
    .hcoin img { width: ${v ? 24 : 26}px; height: auto; display: block; image-rendering: pixelated; }
    .hbar { position: absolute; left: ${HUD_BOX[fmt].barLeft}px; top: ${HUD_BOX[fmt].barTop}px; width: ${HUD_BOX[fmt].barW}px; height: ${v ? 24 : 24}px; background: ${INK}; box-shadow: inset 0 0 0 3px #1B2A55; }
    .hfill { position: absolute; left: 3px; top: 3px; width: ${HUD_BOX[fmt].fillW}px; height: 18px; background: linear-gradient(90deg, #38BDF8, #FFD23F); transform-origin: left center; }
    .hmark { position: absolute; left: 0; top: -11px; width: ${HUD_BOX[fmt].markW}px; height: auto; display: block; image-rendering: pixelated; }
    .hudflash { position: absolute; inset: 0; background: #FFFFFF; opacity: 0; }
    .pop { position: absolute; top: -22px; font-family: "Press Start 2P", monospace; font-size: 14px; line-height: 1; color: #3DFF8B; text-shadow: 2px 2px 0 ${INK}; white-space: nowrap; opacity: 0; }`;
}

function copyCss(fmt) {
  const v = fmt === "v";
  return `
    .copy { position: absolute; left: ${LAYOUT[fmt].copyZone.left}px; top: ${LAYOUT[fmt].copyZone.top}px; width: ${LAYOUT[fmt].copyZone.width}px; height: 0; z-index: 70; }
    .phase { position: absolute; left: 0; top: 0; width: ${LAYOUT[fmt].copyZone.width}px; background: #0B1230; border: 4px solid ${INK}; box-shadow: ${v ? "8px 8px 0" : "7px 7px 0"} ${INK}; padding: ${v ? "18px 22px 20px" : "16px 20px 18px"}; opacity: 0; }
    .phase::before { content: ""; position: absolute; left: -4px; right: -4px; top: -4px; height: ${v ? 10 : 9}px; background: var(--pacc, #38BDF8); }
    .phase.center { left: ${v ? -42 : 356}px; width: ${v ? 780 : 900}px; text-align: center; padding: ${v ? "24px 26px 26px" : "22px 30px 24px"}; }
    .ptitle { font-family: "Pixelify Sans", sans-serif; font-weight: 700; line-height: 0.92; color: #FFFFFF; text-shadow: ${v ? "4px 4px 0" : "3px 3px 0"} ${INK}; letter-spacing: 0.5px; }
    .t-gold { color: #FFD23F; }
    .t-cyan { color: #38BDF8; }
    .psub { font-family: "Pixelify Sans", sans-serif; font-weight: 600; color: #DCE7FF; line-height: 1.16; margin-top: 12px; padding-left: 14px; border-left: 6px solid var(--pacc2, #38BDF8); }
    .phase.center .psub { border-left: 0; padding-left: 0; margin-top: 10px; }
    .stamprow { margin-bottom: ${v ? 12 : 10}px; }
    .stamp { display: inline-block; font-family: "Press Start 2P", monospace; font-size: ${v ? 15 : 12}px; line-height: 1.2; color: ${INK}; background: #FFD23F; padding: ${v ? "8px 10px" : "7px 9px"}; box-shadow: 4px 4px 0 ${INK}; letter-spacing: 1px; white-space: nowrap; }
    .pquote { display: flex; align-items: flex-start; gap: ${v ? 12 : 10}px; background: #06131A; border: 3px solid #3DFF8B; padding: ${v ? "10px 12px" : "8px 10px"}; border-left: 3px solid #3DFF8B; color: #EAF6FF; }
    .qico { width: ${v ? 58 : 42}px; height: auto; flex: none; display: block; image-rendering: pixelated; }`;
}

function whaleCss(fmt) {
  const w = LAYOUT[fmt].whale;
  const base = SLOT_POS[fmt].L;
  return `
    .whale { position: absolute; left: ${base[0]}px; top: ${base[1]}px; width: ${w.w}px; height: ${w.h}px; z-index: 74; }
    .whale-in { position: absolute; inset: 0; transform-origin: 50% 50%; }
    .wf { position: absolute; inset: 0; width: 100%; height: 100%; display: block; image-rendering: pixelated; opacity: 0; }`;
}

function bubbleCss(fmt) {
  const v = fmt === "v";
  return `
    .bub { position: absolute; z-index: 75; background: #FFFFFF; color: ${INK}; border: 4px solid ${INK}; box-shadow: 6px 6px 0 rgba(5, 7, 12, 0.65); padding: ${v ? "9px 16px 11px" : "7px 14px 9px"}; font-family: "Pixelify Sans", sans-serif; font-weight: 700; font-size: ${v ? 32 : 26}px; line-height: 1.05; opacity: 0; }
    .bub .who { display: block; font-family: "Press Start 2P", monospace; font-size: ${v ? 11 : 10}px; line-height: 1; color: #1565C0; margin-bottom: ${v ? 7 : 6}px; letter-spacing: 1px; }
    .bub.tail-l::after { content: ""; position: absolute; left: -14px; top: ${v ? 38 : 32}px; width: 18px; height: 18px; background: #FFFFFF; border-left: 4px solid ${INK}; border-bottom: 4px solid ${INK}; transform: rotate(45deg); }
    .bub.tail-r::after { content: ""; position: absolute; right: -14px; top: ${v ? 38 : 32}px; width: 18px; height: 18px; background: #FFFFFF; border-right: 4px solid ${INK}; border-top: 4px solid ${INK}; transform: rotate(45deg); }`;
}

function finalCss(fmt) {
  const v = fmt === "v";
  return `
    .final { position: absolute; left: ${LAYOUT[fmt].final.left}px; top: ${LAYOUT[fmt].final.top}px; width: ${LAYOUT[fmt].final.width}px; background: #0B1230; border: 5px solid ${INK}; box-shadow: 10px 10px 0 ${INK}; z-index: 72; opacity: 0; text-align: center; padding: ${v ? "26px 28px 22px" : "24px 30px 20px"}; }
    .final::before { content: ""; position: absolute; left: -5px; right: -5px; top: -5px; height: 12px; background: linear-gradient(90deg, #FFD23F, #38BDF8, #FF4D8D); }
    .fc-logo { width: ${v ? 150 : 150}px; height: auto; display: block; margin: 0 auto 2px; image-rendering: pixelated; }
    .fc-word { font-family: "Pixelify Sans", sans-serif; font-weight: 700; font-size: ${v ? 96 : 104}px; line-height: 0.95; color: #FFFFFF; text-shadow: 5px 5px 0 ${INK}; letter-spacing: -1px; }
    .fc-main { margin-top: 6px; }
    .fc-tag { font-family: "Pixelify Sans", sans-serif; font-weight: 700; font-size: ${v ? 44 : 46}px; line-height: 1.1; color: #FFFFFF; }
    .fc-prompt { display: flex; align-items: center; justify-content: center; gap: ${v ? 16 : 20}px; margin-top: ${v ? 14 : 16}px; }
    .fc-start { font-family: "Press Start 2P", monospace; font-size: ${v ? 17 : 19}px; line-height: 1; color: #FFD23F; text-shadow: 3px 3px 0 ${INK}; white-space: nowrap; }
    .fc-url { font-family: "Press Start 2P", monospace; font-size: ${v ? 24 : 27}px; line-height: 1; color: ${INK}; background: #FFD23F; padding: ${v ? "11px 14px" : "12px 16px"}; box-shadow: 5px 5px 0 ${INK}; letter-spacing: 1px; white-space: nowrap; }
    .fc-end { position: absolute; left: 0; right: 0; top: ${v ? 216 : 224}px; height: ${v ? 126 : 128}px; display: flex; align-items: center; justify-content: center; font-family: "Press Start 2P", monospace; font-size: ${v ? 32 : 34}px; line-height: 1.3; color: #3DFF8B; text-shadow: 4px 4px 0 ${INK}; opacity: 0; }
    .fc-sig { font-family: "Pixelify Sans", sans-serif; font-weight: 600; font-size: ${v ? 29 : 30}px; line-height: 1.15; color: #DCE7FF; margin-top: ${v ? 14 : 14}px; }
    .fc-heart { font-size: 0.88em; }
    .fc-copy { font-family: "Press Start 2P", monospace; font-size: ${v ? 12 : 13}px; line-height: 1.5; color: #A9BBDD; margin-top: 7px; letter-spacing: 0.5px; }
    .blackout { position: absolute; inset: 0; background: #000000; z-index: 95; opacity: 0; }`;
}

function buildMarkup(fmt) {
  const L = LAYOUT[fmt];
  const v = fmt === "v";
  const HB = HUD_BOX[fmt];
  const travel = HB.barW - HB.markW;

  // HUD level stacks.
  const lvlItems = LEVELS.map(
    (lv, k) => `<div class="hlvl" id="hl-${k}" style="opacity:${k === 0 ? 1 : 0}">NIVEL ${String(k + 1).padStart(2, "0")}/10</div>`,
  ).join("");
  const nameItems = LEVELS.map(
    (lv, k) => `<div class="hname" id="hn-${k}" style="opacity:${k === 0 ? 1 : 0}">${esc(lv.name)}</div>`,
  ).join("");
  const hearts = `<img class="heart" src="assets/sprites/icon-heart.svg" alt=""><img class="heart" src="assets/sprites/icon-heart.svg" alt=""><img class="heart" src="assets/sprites/icon-heart.svg" alt="">`;
  const pops = LEVELS.slice(1)
    .map((lv, i) => {
      const k = i + 1;
      const frac = lv.start / DURATION;
      const left = Math.round(HB.barLeft + travel * frac - 22);
      return `<span class="pop" id="pop-${k}" style="left:${left}px">+1000</span>`;
    })
    .join("");

  const hud = `
    <div class="hud" id="hud">
      <img class="hlogo" src="assets/sprites/whale-idle-0.svg" alt="">
      <div class="hinfo">${lvlItems}${nameItems}</div>
      <div class="hearts">${hearts}</div>
      <div class="hscore" id="hscore">PUNTOS 000000</div>
      <div class="hcoin"><img src="assets/sprites/icon-coin.svg" alt=""><span id="hcoin">×00</span></div>
      <div class="hbar"><div class="hfill" id="hfill"></div><img class="hmark" id="hmark" src="assets/sprites/whale-idle-0.svg" alt=""></div>
      <div class="hudflash" id="hudflash"></div>
      ${pops}
    </div>`;

  // Copy phases.
  const phases = PHASES.map((p) => {
    const lv = LEVELS.find((l) => p.t0 >= l.start && p.t0 < l.end) || LEVELS[LEVELS.length - 1];
    const center = p.id === "e10a";
    const tp = center
      ? titleParts(p.title, fmt, v ? { maxW: 700, min: 60, max: 98 } : { maxW: 800, min: 56, max: 96 })
      : titleParts(p.title, fmt);
    const stamp = stampFor(p.id);
    const subSize = p.quote ? (v ? 26 : 20) : center ? (v ? 38 : 30) : v ? 30 : 25;
    const stampHtml = stamp
      ? `<div class="stamprow"><span class="stamp" style="background:${STAMP_BG[p.id] || "#FFD23F"}">${esc(stamp.text)}</span></div>`
      : "";
    const subHtml = p.quote
      ? `<div class="psub pquote" style="font-size:${subSize}px"><img class="qico" src="assets/sprites/icon-lock.svg" alt=""><span>${esc(p.sub)}</span></div>`
      : `<div class="psub${center ? " psub-center" : ""}" style="font-size:${subSize}px">${esc(p.sub)}</div>`;
    const style = `--pacc:${lv.theme.acc};--pacc2:${lv.theme.acc2};`;
    return `<div class="phase${center ? " center" : ""}" id="ph-${p.id}" style="${style}">${stampHtml}<div class="ptitle" style="font-size:${tp.size}px">${tp.html}</div>${subHtml}</div>`;
  }).join("\n      ");

  // Whale frames.
  const intervals = {};
  const addIv = (key, a, b) => {
    const arr = (intervals[key] ||= []);
    const last = arr[arr.length - 1];
    if (last && Math.abs(last[1] - a) < 1e-6) last[1] = b;
    else arr.push([a, b]);
  };
  for (const shot of SHOTS) {
    const frames = POSE_FRAMES[shot.pose];
    const step = 0.25;
    const count = Math.round(shot.dur / step);
    for (let k = 0; k < count; k++) {
      const a = shot.start + k * step;
      const b = Math.min(shot.start + shot.dur, a + step);
      addIv(`${shot.pose}-${frames[k % frames.length]}`, a, b);
    }
  }
  let framesHtml = "";
  for (const [pose, frames] of Object.entries(POSE_FRAMES)) {
    for (const f of frames) {
      const key = `${pose}-${f}`;
      const first = (intervals[key] || [])[0];
      const initial = first && first[0] === 0 ? 1 : 0;
      framesHtml += `<img class="wf" id="wf-${key}" src="assets/sprites/whale-${key}.svg" alt="" style="opacity:${initial}">`;
    }
  }

  // Bubbles.
  const bubbles = BUBBLES.map((b) => {
    const dock = bubbleDock(b);
    const left = dock === "R" ? L.bubble.R : L.bubble.L;
    const tail = dock === "R" ? "tail-l" : "tail-r";
    return `<div class="bub ${tail}" id="${b.id}" style="left:${left}px;top:${L.bubble.top}px;width:${L.bubble.width}px"><span class="who" data-layout-ignore>BALLENITA AZUL</span>${esc(b.text)}</div>`;
  }).join("");

  const body = `
    ${hud}
    <div class="copy" id="copy">
      ${phases}
    </div>
    <div class="whale" id="whale">
      <div class="whale-in" id="whale-in">${framesHtml}</div>
    </div>
    ${bubbles}
    <div class="final" id="final">
      <img class="fc-logo" src="assets/sprites/whale-trophy-0.svg" alt="">
      <div class="fc-word"><span class="t-gold">Silver</span><span class="t-cyan">Chat</span></div>
      <div class="fc-main" id="fc-main">
        <div class="fc-tag">Habla con los <span class="t-gold">tuyos.</span></div>
        <div class="fc-prompt"><span class="fc-start" id="fc-start">PRESS START</span><span class="fc-url">silverchat.online</span></div>
      </div>
      <div class="fc-end" id="fc-end">Continuará…</div>
      <div class="fc-sig">Hecho con <span class="fc-heart">💙</span> por tu ballenita azul</div>
      <div class="fc-copy" data-layout-ignore>© 2026 SilverChat</div>
    </div>
    <div class="blackout" id="blackout"></div>`;

  return { body, intervals, dockOf: Object.fromEntries(BUBBLES.map((b) => [b.id, bubbleDock(b)])) };
}

function buildScript(fmt, meta) {
  const HB = HUD_BOX[fmt];
  const travel = HB.barW - HB.markW;
  const id = OVERLAY_ID[fmt];
  const base = SLOT_POS[fmt].L;
  const delta = (slot) => [Math.round((SLOT_POS[fmt][slot][0] - base[0]) * 10) / 10, Math.round((SLOT_POS[fmt][slot][1] - base[1]) * 10) / 10];

  const tl = [];
  // --- HUD level stacks, flash and score pops.
  LEVELS.forEach((lv, k) => {
    if (k === 0) {
      tl.push(`tl.fromTo("#hl-0", { opacity: 1 }, { opacity: 0, duration: 0.001, ease: "none", immediateRender: false }, ${lv.end});`);
      tl.push(`tl.fromTo("#hn-0", { opacity: 1 }, { opacity: 0, duration: 0.001, ease: "none", immediateRender: false }, ${lv.end});`);
    } else {
      tl.push(`tl.fromTo("#hl-${k}", { opacity: 0 }, { opacity: 1, duration: 0.001, ease: "none", immediateRender: false }, ${lv.start});`);
      tl.push(`tl.fromTo("#hn-${k}", { opacity: 0 }, { opacity: 1, duration: 0.001, ease: "none", immediateRender: false }, ${lv.start});`);
      if (k < LEVELS.length - 1) {
        tl.push(`tl.fromTo("#hl-${k}", { opacity: 1 }, { opacity: 0, duration: 0.001, ease: "none", immediateRender: false }, ${lv.end});`);
        tl.push(`tl.fromTo("#hn-${k}", { opacity: 1 }, { opacity: 0, duration: 0.001, ease: "none", immediateRender: false }, ${lv.end});`);
      }
    }
    if (k > 0) {
      tl.push(`tl.fromTo("#hudflash", { opacity: 0.55 }, { opacity: 0, duration: 0.45, ease: "steps(4)", immediateRender: false }, ${lv.start});`);
      tl.push(`tl.fromTo("#pop-${k}", { opacity: 1, y: 12 }, { opacity: 0, y: -6, duration: 0.8, ease: "steps(4)", immediateRender: false }, ${lv.start});`);
    }
  });
  tl.push(`tl.fromTo(".heart", { scale: 1 }, { scale: 1.14, duration: 0.5, ease: "steps(2)", yoyo: true, repeat: 177, stagger: 0.06, transformOrigin: "50% 50%" }, 0);`);
  tl.push(`tl.fromTo("#hfill", { scaleX: 0 }, { scaleX: 1, duration: 90, ease: "none" }, 0);`);
  tl.push(`tl.fromTo("#hmark", { x: 0 }, { x: ${travel}, duration: 90, ease: "none" }, 0);`);
  tl.push(`tl.fromTo("#hmark", { rotation: 0 }, { rotation: 8, duration: 0.5, ease: "steps(2)", yoyo: true, repeat: 177, immediateRender: false, transformOrigin: "50% 100%" }, 0);`);
  tl.push(`const hs = { score: 0, coins: 0 };
      const hsEl = document.getElementById("hscore");
      const hcEl = document.getElementById("hcoin");
      tl.fromTo(hs, { score: 0, coins: 0 }, { score: 124800, coins: 48, duration: 90, ease: "none", onUpdate: function () {
        hsEl.textContent = "PUNTOS " + String(Math.round(hs.score)).padStart(6, "0");
        hcEl.textContent = "\\u00D7" + String(Math.floor(hs.coins + 0.0001)).padStart(2, "0");
      } }, 0);`);

  // --- Copy phases.
  for (const p of PHASES) {
    tl.push(`tl.fromTo("#ph-${p.id}", { opacity: 0, y: 26, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.24, ease: "steps(3)", transformOrigin: "0% 0%" }, ${p.t0});`);
    tl.push(`tl.fromTo("#ph-${p.id}", { opacity: 1, y: 0 }, { opacity: 0, y: -14, duration: 0.14, ease: "steps(2)", immediateRender: false }, ${NUM(p.t1 - 0.14)});`);
  }

  // --- Whale movement (x/y), tilt and flips.
  const dirSegs = [];
  const pushDir = (t0, t1, dir) => {
    if (t1 - t0 < 1e-6) return;
    const last = dirSegs[dirSegs.length - 1];
    if (last && last.dir === dir && Math.abs(last.t1 - t0) < 1e-6) last.t1 = t1;
    else dirSegs.push({ t0, t1, dir });
  };
  const addDash = (t0, t1, slotA, slotB) => {
    const [x0, y0] = delta(slotA);
    const [x1, y1] = delta(slotB);
    const d = Math.round((t1 - t0) * 1000) / 1000;
    tl.push(`tl.fromTo("#whale", { x: ${x0}, y: ${y0} }, { x: ${x1}, y: ${y1}, duration: ${d}, ease: "steps(5)", immediateRender: false }, ${t0});`);
    const tilt = x1 > x0 ? 6 : -6;
    tl.push(`tl.fromTo("#whale", { rotation: 0 }, { rotation: ${tilt}, duration: 0.15, ease: "steps(3)", yoyo: true, repeat: 1, immediateRender: false }, ${t0});`);
    pushDir(t0, t1, x1 > x0 ? 1 : -1);
  };
  let prevEnd = null;
  for (const shot of SHOTS) {
    const moves = whaleMoves(shot);
    // A shot that holds the opposite slot from where the previous shot ended
    // gets a quick dash back to its slot at the cut.
    if (prevEnd && moves[0].s0 !== prevEnd && moves[0].s0 === moves[0].s1) {
      addDash(moves[0].t0, Math.min(moves[0].t1, moves[0].t0 + 0.3), prevEnd, moves[0].s0);
    }
    for (const m of moves) {
      const [x0, y0] = delta(m.s0);
      const [x1, y1] = delta(m.s1);
      if (x0 !== x1 || y0 !== y1) {
        const d = Math.round((m.t1 - m.t0) * 1000) / 1000;
        const steps = Math.max(6, Math.round(d * 9));
        tl.push(`tl.fromTo("#whale", { x: ${x0}, y: ${y0} }, { x: ${x1}, y: ${y1}, duration: ${d}, ease: "steps(${steps})", immediateRender: false }, ${m.t0});`);
        const tilt = x1 > x0 ? 6 : -6;
        tl.push(`tl.fromTo("#whale", { rotation: 0 }, { rotation: ${tilt}, duration: 0.18, ease: "steps(3)", yoyo: true, repeat: 1, immediateRender: false }, ${m.t0});`);
        pushDir(m.t0, m.t1, m.s1 === "R" ? 1 : -1);
      } else {
        pushDir(m.t0, m.t1, dirOf(m.s0));
      }
    }
    prevEnd = moves[moves.length - 1].s1;
  }
  let prevDir = null;
  for (const seg of dirSegs) {
    if (prevDir === null) {
      tl.push(`tl.fromTo("#whale-in", { scaleX: ${seg.dir} }, { scaleX: ${seg.dir}, duration: 0.001, ease: "none" }, ${seg.t0});`);
    } else if (seg.dir !== prevDir) {
      tl.push(`tl.fromTo("#whale-in", { scaleX: ${prevDir} }, { scaleX: ${seg.dir}, duration: 0.001, ease: "none", immediateRender: false }, ${seg.t0});`);
    }
    prevDir = seg.dir;
  }
  tl.push(`tl.fromTo("#whale-in", { y: 0 }, { y: -8, duration: 0.5, ease: "steps(2)", yoyo: true, repeat: 177 }, 0);`);

  // --- Whale pose frames.
  for (const [key, arr] of Object.entries(meta.intervals)) {
    for (const [a, b] of arr) {
      if (a > 1e-6) tl.push(`tl.fromTo("#wf-${key}", { opacity: 0 }, { opacity: 1, duration: 0.001, ease: "none", immediateRender: false }, ${NUM(a)});`);
      if (b < DURATION - 1e-6) tl.push(`tl.fromTo("#wf-${key}", { opacity: 1 }, { opacity: 0, duration: 0.001, ease: "none", immediateRender: false }, ${NUM(b)});`);
    }
  }

  // --- Bubbles.
  for (const b of BUBBLES) {
    const dock = meta.dockOf[b.id];
    tl.push(`tl.fromTo("#${b.id}", { opacity: 0, scale: 0.7, y: 10 }, { opacity: 1, scale: 1, y: 0, duration: 0.18, ease: "steps(3)", transformOrigin: "${dock === "R" ? "0% 60%" : "100% 60%"}" }, ${b.t0});`);
    tl.push(`tl.fromTo("#${b.id}", { opacity: 1, y: 0 }, { opacity: 0, y: -10, duration: 0.14, ease: "steps(2)", immediateRender: false }, ${NUM(b.t1 - 0.14)});`);
  }

  // --- Final card and blackout.
  tl.push(`tl.fromTo("#final", { opacity: 0, y: 26, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.26, ease: "steps(4)", transformOrigin: "50% 0%" }, ${FINAL.t0});`);
  tl.push(`tl.fromTo("#final", { opacity: 1, y: 0 }, { opacity: 0, y: -16, duration: 0.18, ease: "steps(2)", immediateRender: false }, ${FINAL.endT});`);
  tl.push(`tl.fromTo("#fc-main", { opacity: 1 }, { opacity: 0, duration: 0.1, ease: "steps(2)", immediateRender: false }, ${NUM(FINAL.contT - 0.12)});`);
  tl.push(`tl.fromTo("#fc-end", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.2, ease: "steps(3)", immediateRender: false }, ${FINAL.contT});`);
  tl.push(`tl.fromTo("#fc-start", { opacity: 1 }, { opacity: 0.2, duration: 0.4, ease: "steps(1)", yoyo: true, repeat: 12, immediateRender: false }, ${NUM(FINAL.t0 + 0.3)});`);
  tl.push(`tl.fromTo("#blackout", { opacity: 0 }, { opacity: 1, duration: ${FINAL.blackDur}, ease: "power1.in", immediateRender: false }, ${FINAL.blackT});`);

  return `(function () {
      const tl = gsap.timeline({ paused: true });
      ${tl.join("")}
      window.__timelines["${id}"] = tl;
      tl.seek(0);
    })();`;
}

export function buildOverlay(fmt) {
  const id = OVERLAY_ID[fmt];
  const L = LAYOUT[fmt];
  const meta = buildMarkup(fmt);
  const css = `
    #root { position: absolute; inset: 0; overflow: hidden; font-family: "Pixelify Sans", sans-serif; }
    ${hudCss(fmt)}
    ${copyCss(fmt)}
    ${whaleCss(fmt)}
    ${bubbleCss(fmt)}
    ${finalCss(fmt)}`;
  return `<template>
  <style>
    ${fontCss()}
    ${css}
  </style>
  <div id="root" data-composition-id="${id}" data-width="${L.W}" data-height="${L.H}">
    ${meta.body}
  </div>
  <script>${buildScript(fmt, meta)}</script>
</template>
`;
}
