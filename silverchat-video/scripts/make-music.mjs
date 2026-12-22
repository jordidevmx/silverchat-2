// Synthesizes the original "SilverChat 16-Bit Celebration" soundtrack:
// 120 BPM chiptune (pulse lead, triangle bass, noise drums, arpeggios) plus
// retro SFX cues synced to the whale and the level cuts. Deterministic
// (seeded PRNG), no samples, no voice. Writes assets/music/silverchat-16bit-celebration.mp3
// (48 kHz stereo, 90.000 s, fade-in 0.5 s, fade-out 1.5 s).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const outDir = path.join(projectRoot, "assets", "music");
mkdirSync(outDir, { recursive: true });

const SR = 48000;
const DUR = 90;
const N = SR * DUR;
const BEAT = 0.5; // 120 BPM
const BAR = 2.0; // 4/4
const S16 = 0.125;
const S8 = 0.25;
const TAU = Math.PI * 2;
const L = new Float32Array(N);
const R = new Float32Array(N);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261221);
const noiseRng = mulberry32(77123);
const noiseBuf = new Float32Array(SR * 3);
for (let i = 0; i < noiseBuf.length; i++) noiseBuf[i] = noiseRng() * 2 - 1;
function noiseAt(i) {
  return noiseBuf[i % noiseBuf.length];
}

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// ---- Band-limited chip voices (Fourier series, normalized to |v| <= 1) ----

// Pulse wave with configurable duty (0.125, 0.25, 0.5). Supports linear
// frequency slide (SFX jumps / kicks / risers) and exponential decay.
function pulse(t, dur, freq, amp, opts = {}) {
  const {
    duty = 0.5,
    pan = 0,
    attack = 0.002,
    release = 0.012,
    decay = 0,
    slideTo = 0,
  } = opts;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  if (i1 <= i0 || freq <= 0) return;
  const f1 = slideTo > 0 ? freq * slideTo : freq;
  const nyq = 0.45 * SR;
  const nMax = Math.max(1, Math.min(18, Math.floor(nyq / Math.max(freq, f1))));
  const co = [];
  let norm = 0;
  for (let n = 1; n <= nMax; n++) {
    const a = (2 * Math.sin(TAU * n * duty)) / (n * Math.PI);
    const b = (2 * (1 - Math.cos(TAU * n * duty))) / (n * Math.PI);
    co.push([n, a, b]);
    norm += Math.hypot(a, b);
  }
  if (norm <= 0) return;
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  const slide = slideTo > 0 && f1 !== freq;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    let env = 1;
    if (attack > 0 && lt < attack) env = lt / attack;
    const rt = dur - lt;
    if (release > 0 && rt < release) env *= Math.max(0, rt / release);
    if (decay > 0) env *= Math.exp(-lt * decay);
    const e = amp * env;
    if (e <= 1e-6) continue;
    const phi = slide
      ? TAU * (freq * lt + ((f1 - freq) * lt * lt) / (2 * dur))
      : TAU * freq * lt;
    let sl = 0;
    let sr = 0;
    for (let k = 0; k < co.length; k++) {
      const [n, a, b] = co[k];
      const p = n * phi;
      const v = a * Math.cos(p) + b * Math.sin(p);
      sl += v;
      sr += v;
    }
    const g = (e / norm) * 1.02;
    L[i] += sl * g * panL;
    R[i] += sr * g * panR;
  }
}

// Triangle wave (odd harmonics, 1/k^2, alternating sign). Used for bass, kicks.
function tri(t, dur, freq, amp, opts = {}) {
  const { pan = 0, attack = 0.004, release = 0.02, decay = 0, slideTo = 0 } = opts;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  if (i1 <= i0 || freq <= 0) return;
  const f1 = slideTo > 0 ? freq * slideTo : freq;
  const nyq = 0.45 * SR;
  const kMax = Math.max(1, Math.min(11, Math.floor(nyq / Math.max(freq, f1))));
  const hs = [];
  let norm = 0;
  for (let k = 1; k <= kMax; k += 2) {
    const sign = k % 4 === 1 ? 1 : -1;
    const g = sign / (k * k);
    hs.push([k, g]);
    norm += Math.abs(g);
  }
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  const slide = slideTo > 0 && f1 !== freq;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    let env = 1;
    if (attack > 0 && lt < attack) env = lt / attack;
    const rt = dur - lt;
    if (release > 0 && rt < release) env *= Math.max(0, rt / release);
    if (decay > 0) env *= Math.exp(-lt * decay);
    const e = (amp * env) / norm;
    if (e <= 1e-6) continue;
    const phi = slide
      ? TAU * (freq * lt + ((f1 - freq) * lt * lt) / (2 * dur))
      : TAU * freq * lt;
    let sl = 0;
    for (let k = 0; k < hs.length; k++) sl += hs[k][1] * Math.sin(hs[k][0] * phi);
    L[i] += sl * e * panL;
    R[i] += sl * e * panR;
  }
}

// ---- Noise drums ----
function chipKick(t, amp = 0.38, dur = 0.16) {
  tri(t, dur, 185, amp, { attack: 0.001, decay: 17, release: 0.02, slideTo: 0.25 });
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + 0.014) * SR));
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const v = noiseAt(i + 31) * Math.exp(-lt * 260) * amp * 0.3;
    L[i] += v;
    R[i] += v;
  }
}
function chipSnare(t, amp = 0.14) {
  tri(t, 0.07, 190, amp * 0.85, { attack: 0.001, decay: 42, release: 0.01 });
  const dur = 0.13;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let prev = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const n = noiseAt(i + 9001);
    const hp = n - prev * 0.75;
    prev = n;
    const v = hp * Math.exp(-lt * 33) * Math.min(1, lt / 0.0015) * amp * 1.15;
    L[i] += v * 0.95;
    R[i] += v * 1.04;
  }
}
function chipHat(t, amp = 0.05, open = false, pan = 0.15) {
  const dur = open ? 0.16 : 0.045;
  const decay = open ? 22 : 125;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  let prev = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const n = noiseAt(i + 501);
    const hp = n - prev;
    prev = n;
    const v = hp * Math.exp(-lt * decay) * Math.min(1, lt / 0.0008) * amp;
    L[i] += v * panL;
    R[i] += v * panR;
  }
}
function chipCrash(t, amp = 0.1, dur = 1.4) {
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let prevL = 0;
  let prevR = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const env = Math.exp(-lt * (3.4 + 1.6 / dur)) * Math.min(1, lt / 0.003);
    const nl = noiseAt(i + 123);
    const nr = noiseAt(i + 7777);
    const hl = nl - prevL * 0.9;
    const hr = nr - prevR * 0.9;
    prevL = nl;
    prevR = nr;
    L[i] += hl * env * amp * 0.85;
    R[i] += hr * env * amp * 0.85;
  }
}
function boom(t, amp = 0.4) {
  chipKick(t, amp, 0.32);
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + 0.8) * SR));
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const v = Math.sin(TAU * 47 * lt) * Math.exp(-lt * 4.2) * Math.min(1, lt / 0.008) * amp * 0.5;
    L[i] += v;
    R[i] += v;
  }
}
function riser(t, dur, amp = 0.1, targetFreq = 1) {
  pulse(t, dur, 110, amp * 0.32, {
    duty: 0.125,
    slideTo: 8 * targetFreq,
    attack: dur * 0.82,
    release: 0.02,
    pan: -0.15,
  });
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let lpL = 0;
  let lpR = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const p = Math.min(1, lt / dur);
    const coef = 0.03 + 0.4 * p * p;
    lpL += (noiseAt(i + 2000) - lpL) * coef;
    lpR += (noiseAt(i + 5000) - lpR) * coef;
    const env = p * p * amp;
    L[i] += lpL * 1.7 * env;
    R[i] += lpR * 1.7 * env;
  }
}

// ---- Retro SFX ----
function sfxJump(t, amp = 0.18, pan = 0) {
  pulse(t, 0.14, 240, amp, { duty: 0.25, slideTo: 3.3, pan, decay: 5, attack: 0.001, release: 0.02 });
}
function sfxCoin(t, amp = 0.17, pan = 0) {
  pulse(t, 0.055, midi(83), amp, { duty: 0.5, pan, release: 0.004 });
  pulse(t + 0.055, 0.24, midi(88), amp * 0.95, { duty: 0.5, pan, decay: 7, release: 0.03 });
}
function sfxPowerUp(t, amp = 0.17, pan = 0) {
  const seq = [72, 76, 79, 84, 88, 91, 96];
  seq.forEach((m, i) => {
    const last = i === seq.length - 1;
    pulse(t + i * 0.045, last ? 0.3 : 0.055, midi(m), amp * (0.8 + i * 0.035), {
      duty: 0.25,
      pan,
      decay: last ? 5 : 2,
      release: 0.015,
    });
  });
}
function sfxOneUp(t, amp = 0.2) {
  const notes = [76, 79, 88, 84, 86, 91]; // E5 G5 E6 C6 D6 G6
  notes.forEach((m, i) => {
    const last = i === 5;
    pulse(t + i * 0.09, last ? 0.42 : 0.11, midi(m), amp, {
      duty: 0.5,
      decay: last ? 4 : 1.6,
      release: 0.03,
      pan: i % 2 === 0 ? -0.12 : 0.12,
    });
  });
}
function sfxBlock(t, amp = 0.18, pan = 0) {
  tri(t, 0.09, 150, amp * 1.2, { decay: 32, attack: 0.001, release: 0.01, pan });
  const dur = 0.075;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const v = noiseAt(i + 3301) * Math.exp(-lt * 62) * amp * 0.85;
    L[i] += v;
    R[i] += v;
  }
}
function sfxLock(t, amp = 0.24) {
  tri(t, 0.1, 230, amp, { decay: 26, attack: 0.001, release: 0.01, slideTo: 0.6 });
  tri(t + 0.12, 0.14, 170, amp * 0.9, { decay: 22, attack: 0.001, release: 0.01, slideTo: 0.55 });
  pulse(t + 0.12, 0.07, 520, amp * 0.25, { duty: 0.125, decay: 40 });
}
function sfxUnlock(t, amp = 0.22) {
  tri(t, 0.1, 210, amp, { decay: 28, attack: 0.001, release: 0.01, slideTo: 0.62 });
  pulse(t + 0.09, 0.075, midi(84), amp * 0.8, { duty: 0.5, decay: 4, release: 0.01 });
  pulse(t + 0.165, 0.075, midi(88), amp * 0.85, { duty: 0.5, decay: 4, release: 0.01 });
  pulse(t + 0.24, 0.3, midi(91), amp * 0.9, { duty: 0.5, decay: 5, release: 0.04 });
}
function sfxFanfare(t, amp = 0.2) {
  const seq = [72, 76, 79, 84];
  seq.forEach((m, i) => {
    const last = i === seq.length - 1;
    pulse(t + i * 0.1, last ? 0.42 : 0.095, midi(m), amp * 0.85, {
      duty: 0.5,
      decay: last ? 4 : 1.5,
      release: 0.025,
      pan: i % 2 === 0 ? -0.18 : 0.18,
    });
  });
}
function sfxConfetti(t, amp = 0.16) {
  // Sparkle burst: quick pentatonic pops plus a soft noise wash.
  const penta = [84, 86, 88, 91, 93, 96, 98, 100];
  for (let i = 0; i < 9; i++) {
    const when = t + i * 0.055 + rng() * 0.02;
    const m = penta[Math.floor(rng() * penta.length)];
    pulse(when, 0.09, midi(m), amp * (0.35 + rng() * 0.3), {
      duty: 0.125,
      pan: (rng() - 0.5) * 0.9,
      decay: 18,
      release: 0.01,
    });
  }
  const dur = 0.5;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let prevL = 0;
  let prevR = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const env = Math.exp(-lt * 7.5) * Math.min(1, lt / 0.004);
    const nl = noiseAt(i + 222);
    const nr = noiseAt(i + 6111);
    const hl = nl - prevL * 0.85;
    const hr = nr - prevR * 0.85;
    prevL = nl;
    prevR = nr;
    L[i] += hl * env * amp * 0.55;
    R[i] += hr * env * amp * 0.55;
  }
}
function sfxHeart(t, amp = 0.16, pan = 0) {
  pulse(t, 0.085, midi(88), amp, { duty: 0.5, pan, decay: 5, release: 0.01 });
  pulse(t + 0.085, 0.22, midi(91), amp, { duty: 0.5, pan, decay: 6, release: 0.03 });
}
function sfxVoice(t, amp = 0.14) {
  // Three short "voice" blips.
  const notes = [76, 81, 79];
  notes.forEach((m, i) =>
    pulse(t + i * 0.11, 0.1, midi(m), amp, {
      duty: 0.25,
      pan: (i - 1) * 0.2,
      decay: 4,
      release: 0.02,
    }),
  );
}
function sfxStar(t, amp = 0.1, pan = 0) {
  [88, 91, 96].forEach((m, i) =>
    pulse(t + i * 0.05, i === 2 ? 0.16 : 0.055, midi(m), amp * (0.85 + i * 0.08), {
      duty: 0.125,
      pan,
      decay: i === 2 ? 10 : 5,
      release: 0.015,
    }),
  );
}

// ---- Harmony ----
const CH = {
  C: { bass: 36, notes: [60, 64, 67] },
  Em: { bass: 40, notes: [52, 55, 59] },
  F: { bass: 41, notes: [53, 57, 60] },
  G: { bass: 43, notes: [55, 59, 62] },
  Am: { bass: 45, notes: [57, 60, 64] },
  Dm: { bass: 38, notes: [50, 53, 57] },
  Bb: { bass: 46, notes: [58, 62, 65] },
  Gm: { bass: 43, notes: [55, 58, 62] },
  A: { bass: 45, notes: [57, 61, 64] },
};

function barsFrom(t0, t1, names) {
  const out = [];
  for (let i = 0; ; i++) {
    const a = t0 + i * BAR;
    if (a >= t1 - 1e-6) break;
    const b = Math.min(t1, a + BAR);
    out.push({ t: a, len: b - a, name: names[Math.min(i, names.length - 1)], idx: i });
  }
  return out;
}

// Per-bar grooves ---------------------------------------------------------
function bass8(bar, pattern, amp = 0.24) {
  const c = CH[bar.name];
  for (let s = 0; s < 8; s++) {
    const off = s * S8;
    if (off >= bar.len - 0.01) break;
    tri(bar.t + off, 0.19, midi(c.bass + pattern[s % pattern.length]), amp, {
      attack: 0.003,
      decay: 2.4,
      release: 0.03,
    });
  }
}
function bass16(bar, pattern, amp = 0.2) {
  const c = CH[bar.name];
  for (let s = 0; s < 16; s++) {
    const off = s * S16;
    if (off >= bar.len - 0.01) break;
    tri(bar.t + off, 0.095, midi(c.bass + pattern[s % pattern.length]), amp, {
      attack: 0.002,
      decay: 4,
      release: 0.02,
    });
  }
}
function drums(bar, opts = {}) {
  const {
    kick = "two", // "two" | "four" | "light" | "none"
    kickAmp = 0.34,
    snare = true,
    snareAmp = 0.13,
    hat8 = true,
    hat16 = false,
    hatAmp = 0.036,
    openHat = false,
    openAmp = 0.04,
    until = bar.len,
  } = opts;
  const t = bar.t;
  const end = Math.min(bar.len, until);
  const at = (off) => off < end - 1e-6;
  const ks = kick === "four" ? [0, 0.5, 1.0, 1.5] : kick === "two" ? [0, 1.0] : kick === "light" ? [0] : [];
  for (const k of ks) if (at(k)) chipKick(t + k, k === 0 ? kickAmp : kickAmp * 0.88);
  if (snare) {
    for (const s of [0.5, 1.5]) if (at(s)) chipSnare(t + s, snareAmp);
  }
  if (hat8) {
    for (let s = 0; s < 8; s++) {
      const off = s * S8;
      if (!at(off)) break;
      chipHat(t + off, s % 2 === 0 ? hatAmp : hatAmp * 0.7, false, 0.16);
    }
  }
  if (hat16) {
    for (let s = 0; s < 16; s++) {
      const off = s * S16;
      if (!at(off)) break;
      chipHat(t + off, hatAmp * 0.6, false, -0.22);
    }
  }
  if (openHat) {
    for (const o of [0.25, 0.75, 1.25, 1.75]) if (at(o)) chipHat(t + o, openAmp, true, -0.14);
  }
}
function arp16(bar, opts = {}) {
  const {
    lo = 24,
    duty = 0.125,
    amp = 0.055,
    pattern = [0, 1, 2, 1, 0, 1, 2, 3],
    decay = 5,
    echo = 0,
    until = bar.len,
    sparkle = false,
  } = opts;
  const c = CH[bar.name];
  const end = Math.min(bar.len, until);
  for (let s = 0; s < 16; s++) {
    const off = s * S16;
    if (off >= end - 1e-6) break;
    const pi = pattern[s % pattern.length];
    const m = (pi === 3 ? c.notes[0] + 12 : c.notes[pi % 3]) + lo;
    const pan = s % 2 === 0 ? -0.38 : 0.38;
    const v = sparkle && s % 4 === 2 ? amp * 1.35 : amp;
    pulse(bar.t + off, 0.115, midi(m), v, { duty, pan, decay, release: 0.015 });
    if (echo > 0) {
      pulse(bar.t + off + 0.375, 0.1, midi(m), v * echo, { duty, pan: -pan, decay: decay * 1.4, release: 0.015 });
      pulse(bar.t + off + 0.75, 0.09, midi(m), v * echo * echo, { duty, pan, decay: decay * 1.8, release: 0.015 });
    }
  }
}
function leadLine(bar, notes, opts = {}) {
  const {
    duty = 0.25,
    amp = 0.22,
    decay = 1.1,
    pan = 0,
    release = 0.025,
    gate = 0.93,
    octave = 0,
    octaveAmp = 0,
  } = opts;
  for (const [off, m, durBeats] of notes) {
    const t = bar.t + off * BEAT;
    if (t >= bar.t + bar.len - 0.01) continue;
    const d = Math.min(durBeats * BEAT * gate, bar.t + bar.len - t);
    pulse(t, d, midi(m), amp, { duty, pan, decay, release });
    if (octaveAmp > 0) {
      pulse(t, d * 0.9, midi(m + octave), octaveAmp, { duty: 0.125, pan: -pan * 0.5, decay: decay * 2.4, release });
    }
  }
}
function chordStab(t, bar, opts = {}) {
  const { lo = 12, amp = 0.055, dur = 0.1, duty = 0.5, decay = 5, pan = 0 } = opts;
  for (const m of CH[bar.name].notes) {
    pulse(t, dur, midi(m + lo), amp, { duty, pan, decay, release: 0.015 });
  }
}

// =========================================================================
// 1) 0–6 s — PRESS START fanfare + driving intro
// =========================================================================
sfxFanfare(0.0, 0.26);
chipCrash(0.0, 0.07, 0.9);
for (const bar of barsFrom(0, 6, ["C", "F", "G"])) {
  const c = CH[bar.name];
  bass8(bar, [0, 0, 12, 0, 7, 0, 12, 7], 0.2);
  if (bar.idx === 0) {
    drums(bar, { kick: "two", kickAmp: 0.26, snare: false, hat8: true, hatAmp: 0.026 });
  } else {
    drums(bar, { kick: "two", kickAmp: 0.32, snare: true, snareAmp: 0.11, hatAmp: 0.034 });
    arp16(bar, { lo: 12, duty: 0.25, amp: 0.12, pattern: [0, 1, 2, 3, 2, 1, 2, 3], decay: 2.5 });
  }
  if (bar.idx === 1) pulse(bar.t + 0.5, 0.2, midi(84), 0.12, { duty: 0.125, decay: 4, pan: 0.25 });
  if (bar.idx === 2) {
    for (let s = 0; s < 8; s++) chipSnare(5.0 + s * S16, 0.05 + s * 0.011);
  }
}
riser(4.4, 1.6, 0.055, 1.0);

// =========================================================================
// 2) 6–13 s — HERO THEME (C Am F G)
// =========================================================================
chipCrash(6.0, 0.1, 1.4);
sfxJump(6.0, 0.15);
const heroBars = barsFrom(6, 13, ["C", "Am", "F", "G"]);
const heroMel = [
  [[0, 76, 1], [1, 79, 1], [2, 84, 1.5], [3.5, 79, 0.5]],
  [[0, 81, 1], [1, 84, 1], [2, 81, 1], [3, 76, 1]],
  [[0, 77, 1], [1, 81, 1], [2, 84, 1], [3, 86, 0.5], [3.5, 84, 0.5]],
  [[0, 83, 1], [1, 86, 1]],
];
heroBars.forEach((bar, i) => {
  bass8(bar, [0, 0, 7, 0, 0, 7, 12, 7], 0.24);
  drums(bar, {
    kick: "two",
    kickAmp: 0.36,
    snare: true,
    snareAmp: 0.13,
    hatAmp: 0.04,
    openHat: i >= 1,
    openAmp: 0.042,
  });
  leadLine(bar, heroMel[i], { duty: 0.25, amp: 0.22, decay: 1.1, octave: 12, octaveAmp: 0.05 });
  if (i >= 1) arp16(bar, { lo: 24, amp: 0.05, duty: 0.125, pattern: [0, 1, 2, 1] });
});
sfxCoin(9.5, 0.13, -0.2);
sfxStar(12.0, 0.09, 0.2);

// =========================================================================
// 3) 13–21 s — BUBBLE-WORLD GROOVE (F G Em Am)
// =========================================================================
sfxPowerUp(13.0, 0.15);
chipCrash(13.0, 0.07, 1.0);
for (const bar of barsFrom(13, 21, ["F", "G", "Em", "Am"])) {
  const c = CH[bar.name];
  bass8(bar, [0, 12, 0, 12, 0, 12, 7, 12], 0.23);
  drums(bar, {
    kick: "two",
    kickAmp: 0.34,
    snare: true,
    snareAmp: 0.12,
    hat8: false,
    hat16: true,
    hatAmp: 0.032,
    openHat: true,
    openAmp: 0.038,
  });
  arp16(bar, { lo: 24, amp: 0.058, duty: 0.125, pattern: [0, 1, 2, 1, 0, 1, 2, 3] });
  for (const o of [0.25, 1.25]) chordStab(bar.t + o, bar, { lo: 12, amp: 0.05, dur: 0.09, duty: 0.25, decay: 6 });
  const mel = [];
  const pat = [0, 2, 1, 2, 3, 2, 1, 2];
  for (let s = 0; s < 8; s++) {
    const off = s * S8;
    if (off >= bar.len - 0.01) break;
    const pi = pat[s];
    mel.push([off / BEAT, (pi === 3 ? c.notes[0] + 12 : c.notes[pi % 3]) + 12, 0.5]);
  }
  leadLine(bar, mel, { duty: 0.25, amp: 0.165, decay: 3.2, gate: 0.85, octave: 12, octaveAmp: 0.045 });
  if (bar.idx === 2) sfxJump(17.0, 0.12, 0.15);
  if (bar.idx === 3) sfxStar(19.0, 0.08, -0.2);
}

// =========================================================================
// 4) 21–27 s — POWER-UP RISER (Am F G)
// =========================================================================
sfxPowerUp(21.0, 0.19);
chipCrash(21.0, 0.07, 1.0);
const riserBars = barsFrom(21, 27, ["Am", "F", "G"]);
riserBars.forEach((bar, i) => {
  const c = CH[bar.name];
  bass8(bar, [0, 0, 12, 0, 7, 0, 12, 7], 0.23);
  if (i === 0) {
    drums(bar, { kick: "two", kickAmp: 0.33, snare: true, snareAmp: 0.1, hat8: true, hatAmp: 0.036 });
  } else if (i === 1) {
    drums(bar, { kick: "four", kickAmp: 0.34, snare: true, snareAmp: 0.11, hat8: false, hat16: true, hatAmp: 0.034 });
  } else {
    // final bar: build, then a 0.25 s pickup gap before the drop at 27 s
    drums(bar, { kick: "four", kickAmp: 0.36, snare: false, hat8: false, hat16: true, hatAmp: 0.032, until: 1.75 });
    for (let s = 0; s < 14; s++) {
      if (s * S16 < 1.75 - 1e-6) chipSnare(25.0 + s * S16 + (s === 13 ? 0.02 : 0), 0.05 + s * 0.006);
    }
  }
  // rising arpeggio, climbing each bar
  const octShift = [0, 12, 24][i];
  for (let s = 0; s < 16; s++) {
    const off = s * S16;
    if (i === 2 && off >= 1.75 - 1e-6) break;
    const idx = s % 6;
    const oct = [0, 0, 0, 12, 12, 12][idx];
    const pi = [0, 1, 2, 0, 1, 2][s % 6];
    const m = c.notes[pi] + 12 + oct + octShift;
    pulse(bar.t + off, 0.115, midi(m), 0.06 + i * 0.006, {
      duty: 0.25,
      pan: s % 2 === 0 ? -0.3 : 0.3,
      decay: 5,
      release: 0.015,
    });
  }
  for (const o of [0, 1.0]) {
    if (i === 2 && o >= 1.75) continue;
    chordStab(bar.t + o, bar, { lo: 12, amp: 0.085, dur: 0.2, duty: 0.5, decay: 3 });
  }
});
sfxStar(21.5, 0.1, 0.2);
sfxJump(23.0, 0.12, -0.2);
sfxCoin(25.0, 0.13, 0.2);
riser(25.25, 1.75, 0.09, 1.1);

// =========================================================================
// 5) 27–39 s — ADVENTURE THEME (C G Am F C G)
// =========================================================================
boom(27.0, 0.34);
chipCrash(27.0, 0.13, 1.7);
const advBars = barsFrom(27, 39, ["C", "G", "Am", "F", "C", "G"]);
const advMel = [
  [[0, 76, 1], [1, 79, 1], [2, 84, 1], [3, 86, 0.5], [3.5, 84, 0.5]],
  [[0, 83, 1], [1, 86, 1], [2, 83, 0.5], [2.5, 81, 0.5], [3, 79, 1]],
  [[0, 81, 1], [1, 84, 1], [2, 81, 0.5], [2.5, 79, 0.5], [3, 76, 1]],
  [[0, 77, 1], [1, 81, 1], [2, 84, 0.5], [2.5, 83, 0.5], [3, 81, 1]],
  [[0, 76, 0.5], [0.5, 79, 0.5], [1, 84, 1], [2, 86, 0.5], [2.5, 88, 0.5], [3, 86, 0.5], [3.5, 84, 0.5]],
  [[0, 83, 1], [1, 86, 1], [2, 88, 0.5], [2.5, 86, 0.5], [3, 83, 0.5], [3.5, 79, 0.5]],
];
advBars.forEach((bar, i) => {
  const until = i === 5 ? 1.75 : bar.len;
  bass8(bar, [0, 0, 7, 0, 0, 7, 12, 7], 0.24);
  drums(bar, {
    kick: i === 5 ? "four" : "two",
    kickAmp: 0.36,
    snare: true,
    snareAmp: 0.13,
    hat8: true,
    hat16: i >= 2,
    hatAmp: 0.04,
    openHat: i >= 1,
    openAmp: 0.045,
    until: i === 5 ? 1.5 : bar.len,
  });
  if (i === 5) {
    for (let s = 0; s < 4; s++) chipSnare(38.5 + s * S16, 0.07 + s * 0.025);
  }
  leadLine(bar, advMel[i], {
    duty: 0.25,
    amp: 0.225,
    decay: 1.0,
    octave: -12,
    octaveAmp: i >= 3 ? 0.055 : 0,
    gate: 0.92,
  });
  if (i >= 2) arp16(bar, { lo: 24, amp: 0.044, duty: 0.125, pattern: [0, 2, 1, 2] });
});
sfxHeart(30.8, 0.17, 0.15);
sfxVoice(34.0, 0.14);
sfxCoin(36.0, 0.14, 0.2);
sfxStar(37.6, 0.09, -0.2);

// =========================================================================
// 6) 39–51 s — BONUS ROUND (F G Em Am F G), SFX hit on every sub-cut
// =========================================================================
chipCrash(39.0, 0.08, 1.0);
const bonusBars = barsFrom(39, 51, ["F", "G", "Em", "Am", "F", "G"]);
bonusBars.forEach((bar, i) => {
  const c = CH[bar.name];
  bass16(bar, [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 7, 12, 7, 12], 0.2);
  drums(bar, {
    kick: "four",
    kickAmp: 0.34,
    snare: true,
    snareAmp: 0.125,
    hat8: false,
    hat16: true,
    hatAmp: 0.032,
    openHat: true,
    openAmp: 0.036,
  });
  arp16(bar, { lo: 24, amp: 0.058, duty: 0.125, pattern: [0, 2, 1, 2, 3, 2, 1, 2], sparkle: true });
  for (const o of [0.25, 0.75, 1.25, 1.75]) chordStab(bar.t + o, bar, { lo: 12, amp: 0.048, dur: 0.085, duty: 0.5, decay: 8 });
  const mel = [];
  const pat = [0, 2, 1, 2, 0, 2, 3, 2];
  for (let s = 0; s < 8; s++) {
    const pi = pat[s];
    mel.push([s * 0.5, (pi === 3 ? c.notes[0] + 12 : c.notes[pi % 3]) + 12, 0.34]);
  }
  leadLine(bar, mel, { duty: 0.25, amp: 0.168, decay: 4.5, gate: 0.8, octave: 12, octaveAmp: 0.04 });
});
// Sub-cut SFX hits: 39 / 40.5 / 42 / 43.5 / 45 / 46.5 / 48 / 49.5 / 51
sfxBlock(39.0, 0.18);
sfxCoin(40.5, 0.17, -0.25);
sfxBlock(42.0, 0.18);
sfxCoin(43.5, 0.17, 0.25);
sfxBlock(45.0, 0.18);
sfxCoin(46.5, 0.17, -0.25);
sfxBlock(48.0, 0.18);
sfxCoin(49.5, 0.17, 0.25);
sfxFanfare(51.0, 0.19);
chipCrash(51.0, 0.09, 1.4);

// =========================================================================
// 7) 51–61 s — SECRET LEVEL (Dm Bb Gm A Dm): stealth then unlock
// =========================================================================
boom(51.0, 0.26);
sfxLock(51.0, 0.24);
const secretBars = barsFrom(51, 61, ["Dm", "Bb", "Gm", "A", "Dm"]);
const secretMel = [
  [[0, 74, 1], [1, 77, 1], [2, 81, 1.5], [3.5, 77, 0.5]],
  [[0, 70, 1], [1, 74, 1], [2, 77, 1.5], [3.5, 74, 0.5]],
  [[0, 67, 1], [1, 70, 1], [2, 74, 1.5], [3.5, 70, 0.5]],
  [[0, 69, 1], [1, 73, 1], [2, 76, 1.5], [3.5, 73, 0.5]],
  [[0, 74, 1], [1, 77, 1], [2, 81, 1.5], [3.5, 86, 0.5]],
];
secretBars.forEach((bar, i) => {
  const stealth = i < 2; // 51–55 s
  const c = CH[bar.name];
  if (stealth) {
    for (const [off, m, dur] of [[0, 0, 0.42], [0.75, 7, 0.2], [1.25, 12, 0.2], [1.75, 7, 0.2]]) {
      tri(bar.t + off, dur, midi(c.bass + m), 0.22, { attack: 0.004, decay: 2.2, release: 0.04 });
    }
    chipKick(bar.t, 0.25);
    chipKick(bar.t + 1.0, 0.2);
    chipSnare(bar.t + 0.5, 0.055);
    chipSnare(bar.t + 1.5, 0.055);
    for (let s = 0; s < 16; s++) {
      chipHat(bar.t + s * S16, s % 4 === 0 ? 0.032 : 0.018, false, s % 2 === 0 ? 0.22 : -0.2);
    }
    arp16(bar, { lo: 12, amp: 0.055, duty: 0.125, pattern: [0, 2, 1, 2], echo: 0.36, decay: 6 });
    leadLine(bar, secretMel[i], { duty: 0.5, amp: 0.115, decay: 1.8, gate: 0.95 });
  } else {
    bass8(bar, [0, 0, 7, 0, 0, 7, 12, 7], 0.23);
    drums(bar, {
      kick: i === 4 ? "four" : "two",
      kickAmp: 0.35,
      snare: true,
      snareAmp: 0.12,
      hat8: true,
      hat16: i >= 3,
      hatAmp: 0.036,
      openHat: i >= 3,
      openAmp: 0.04,
      until: i === 4 ? 1.75 : bar.len,
    });
    arp16(bar, { lo: 24, amp: 0.06, duty: 0.125, pattern: [0, 1, 2, 1, 0, 1, 2, 3], sparkle: true });
    leadLine(bar, secretMel[i], {
      duty: 0.25,
      amp: 0.18,
      decay: 1.4,
      octave: 12,
      octaveAmp: 0.05,
    });
    if (i === 4) {
      for (let s = 0; s < 10; s++) chipSnare(60.0 + s * S16, 0.05 + s * 0.009);
    }
  }
});
sfxUnlock(56.0, 0.23);
sfxStar(56.5, 0.1, 0.2);
sfxCoin(58.0, 0.13, -0.2);
riser(59.0, 2.0, 0.09, 1.15);

// =========================================================================
// 8) 61–71 s — PARTY (C F G C F)
// =========================================================================
boom(61.0, 0.34);
chipCrash(61.0, 0.13, 1.8);
sfxConfetti(61.0, 0.15);
const partyBars = barsFrom(61, 71, ["C", "F", "G", "C", "F"]);
const partyMel = [
  [[0, 72, 0.5], [0.5, 72, 0.5], [1, 74, 0.5], [1.5, 76, 0.5], [2, 79, 1], [3, 76, 0.5], [3.5, 74, 0.5]],
  [[0, 77, 0.5], [0.5, 77, 0.5], [1, 79, 0.5], [1.5, 81, 0.5], [2, 84, 1], [3, 81, 0.5], [3.5, 79, 0.5]],
  [[0, 79, 0.5], [0.5, 79, 0.5], [1, 83, 0.5], [1.5, 84, 0.5], [2, 86, 1], [3, 83, 0.5], [3.5, 81, 0.5]],
  [[0, 72, 0.5], [0.5, 72, 0.5], [1, 74, 0.5], [1.5, 76, 0.5], [2, 79, 0.5], [2.5, 81, 0.5], [3, 84, 1]],
  [[0, 77, 0.5], [0.5, 81, 0.5], [1, 84, 0.5], [1.5, 81, 0.5], [2, 79, 0.5], [2.5, 77, 0.5], [3, 79, 0.5], [3.5, 81, 0.5]],
];
partyBars.forEach((bar, i) => {
  bass8(bar, [0, 0, 12, 0, 7, 0, 12, 7], 0.24);
  drums(bar, {
    kick: "four",
    kickAmp: 0.36,
    snare: true,
    snareAmp: 0.14,
    hat8: true,
    hat16: true,
    hatAmp: 0.038,
    openHat: true,
    openAmp: 0.046,
    until: i === 4 ? 1.75 : bar.len,
  });
  arp16(bar, { lo: 24, amp: 0.055, duty: 0.125, pattern: [0, 2, 1, 2, 3, 2, 1, 2], sparkle: true });
  for (const o of [0.25, 0.75, 1.25, 1.75]) chordStab(bar.t + o, bar, { lo: 12, amp: 0.052, dur: 0.1, duty: 0.5, decay: 6 });
  leadLine(bar, partyMel[i], {
    duty: 0.25,
    amp: 0.235,
    decay: 1.5,
    octave: 12,
    octaveAmp: 0.08,
  });
  if (i === 4) for (let s = 0; s < 4; s++) chipSnare(70.5 + s * S16, 0.06 + s * 0.022);
});
sfxJump(63.0, 0.13, 0.2);
sfxCoin(65.0, 0.15, -0.2);
sfxStar(67.5, 0.09, 0.2);
sfxCoin(69.0, 0.14, 0.25);
sfxStar(70.5, 0.09, -0.2);

// =========================================================================
// 9) 71–80 s — COLLECT / ASCEND (Am F C G + G turnaround)
// =========================================================================
chipCrash(71.0, 0.07, 1.0);
sfxJump(71.0, 0.14);
const ascendBars = barsFrom(71, 80, ["Am", "F", "C", "G", "G"]);
const ascendMel = [
  [69, 72, 76, 81, 84, 81, 76, 72],
  [69, 72, 77, 81, 84, 81, 77, 72],
  [72, 76, 79, 84, 88, 84, 79, 76],
  [71, 74, 79, 83, 86, 83, 79, 74],
  [83, 86, 88, 91],
];
ascendBars.forEach((bar, i) => {
  const c = CH[bar.name];
  const until = i === 4 ? 1.5 : bar.len;
  if (i < 4) bass8(bar, [0, 0, 12, 0, 7, 0, 12, 7], 0.24);
  else {
    for (let s = 0; s < 3; s++) tri(71.0 + 8 * BEAT + s * S8, 0.19, midi(c.bass + [0, 0, 7][s]), 0.22, { decay: 2.4 });
  }
  drums(bar, {
    kick: i >= 1 && i < 4 ? "four" : "two",
    kickAmp: 0.35,
    snare: true,
    snareAmp: 0.12,
    hat8: true,
    hat16: i >= 1,
    hatAmp: 0.036,
    openHat: i >= 2,
    openAmp: 0.042,
    until,
  });
  if (i === 4) {
    for (let s = 0; s < 6; s++) chipSnare(79.0 + s * S16, 0.06 + s * 0.016);
  }
  // ascending arps with an echoing ping-pong tail
  for (let s = 0; s < 16; s++) {
    const off = s * S16;
    if (off >= until - 1e-6) break;
    const pi = s % 3;
    const oct = [0, 12, 24, 12][Math.floor(s / 3) % 4];
    const m = c.notes[pi] + 12 + oct;
    const pan = s % 2 === 0 ? -0.4 : 0.4;
    pulse(bar.t + off, 0.11, midi(m), 0.058, { duty: 0.125, pan, decay: 5, release: 0.015 });
    pulse(bar.t + off + 0.375, 0.09, midi(m), 0.02, { duty: 0.125, pan: -pan, decay: 7, release: 0.015 });
  }
  const mel = [];
  for (let s = 0; s < ascendMel[i].length; s++) {
    const off = i === 4 ? s * 0.5 : s * 0.5;
    mel.push([off, ascendMel[i][s], i === 4 ? 0.42 : 0.5]);
  }
  leadLine(bar, mel, {
    duty: 0.25,
    amp: 0.2,
    decay: 1.6,
    gate: 0.9,
    octave: 12,
    octaveAmp: 0.055,
  });
});
// Pickup coins on the climb
for (const t of [71.5, 72.5, 73.5]) sfxCoin(t, 0.1, t % 1 === 0.5 ? -0.25 : 0.25);
sfxStar(73.0, 0.09, 0.2);
sfxStar(74.0, 0.09, -0.2);
for (let k = 0; k < 8; k++) {
  const t = 75.0 + k * BEAT + BEAT; // 75.5 ... 79.0
  if (t < 79.2) sfxCoin(t, 0.11, k % 2 === 0 ? -0.28 : 0.28);
}
sfxStar(77.5, 0.1, 0.2);
sfxStar(78.5, 0.1, -0.2);
riser(77.5, 2.5, 0.11, 1.25);

// =========================================================================
// 10) 80–90 s — VICTORY FANFARE MEDLEY (C F C G C), resolve + fade
// =========================================================================
boom(80.0, 0.44);
chipCrash(80.0, 0.15, 2.2);
sfxOneUp(80.0, 0.22);
const vicBars = barsFrom(80, 90, ["C", "F", "C", "G", "C"]);
const vicMel = [
  [[0, 76, 0.5], [0.5, 79, 0.5], [1, 84, 0.5], [1.5, 88, 0.5], [2, 86, 0.5], [2.5, 84, 0.5], [3, 84, 1]],
  [[0, 77, 0.5], [0.5, 81, 0.5], [1, 84, 0.5], [1.5, 86, 0.5], [2, 84, 0.5], [2.5, 81, 0.5], [3, 81, 1]],
  [[0, 79, 0.5], [0.5, 84, 0.5], [1, 88, 0.5], [1.5, 91, 0.5], [2, 88, 0.5], [2.5, 86, 0.5], [3, 84, 1]],
  [[0, 83, 0.5], [0.5, 86, 0.5], [1, 91, 0.5], [1.5, 89, 0.5], [2, 86, 0.5], [2.5, 83, 0.5], [3, 79, 0.5], [3.5, 83, 0.5]],
];
vicBars.forEach((bar, i) => {
  const c = CH[bar.name];
  if (i < 4) {
    bass8(bar, [0, 0, 12, 0, 7, 0, 12, 7], 0.25);
    drums(bar, {
      kick: "four",
      kickAmp: 0.36,
      snare: true,
      snareAmp: 0.13,
      hat8: true,
      hat16: true,
      hatAmp: 0.036,
      openHat: true,
      openAmp: 0.044,
    });
    arp16(bar, { lo: 24, amp: 0.058, duty: 0.125, pattern: [0, 2, 1, 2, 3, 2, 1, 2], sparkle: true });
    for (const o of [0.25, 0.75, 1.25, 1.75]) chordStab(bar.t + o, bar, { lo: 12, amp: 0.052, dur: 0.1, duty: 0.5, decay: 6 });
    leadLine(bar, vicMel[i], {
      duty: 0.25,
      amp: 0.235,
      decay: 1.2,
      octave: 12,
      octaveAmp: 0.085,
    });
  } else {
    // Final bar 88–90 s: GAME CLEAR cadence rings out into the fade.
    tri(bar.t, 1.8, midi(c.bass), 0.26, { attack: 0.004, decay: 1.6, release: 0.2 });
    tri(bar.t, 1.4, midi(c.bass + 12), 0.13, { attack: 0.004, decay: 2.0, release: 0.2 });
    for (const m of [72, 76, 79, 84]) {
      pulse(bar.t, 1.55, midi(m), 0.1, { duty: 0.25, decay: 1.5, release: 0.15 });
    }
    pulse(bar.t, 1.5, midi(72), 0.09, { duty: 0.5, decay: 1.2, release: 0.15 });
    // little rising resolution arpeggio
    [84, 88, 91, 96].forEach((m, k) =>
      pulse(bar.t + 0.02 + k * S16, 0.13, midi(m), 0.105 - k * 0.008, {
        duty: 0.125,
        pan: k % 2 === 0 ? -0.25 : 0.25,
        decay: 5,
        release: 0.02,
      }),
    );
  }
});
sfxCoin(82.0, 0.15, -0.2);
sfxStar(83.2, 0.09, 0.2);
// Final card lands at 84.05 s: chime + sparkle burst.
sfxStar(84.1, 0.11, 0.15);
sfxConfetti(84.25, 0.12);
// "Continuará…" lands at 87.95 s: final fanfare + confetti + crash.
sfxFanfare(88.0, 0.24);
sfxConfetti(88.0, 0.13);
chipCrash(88.0, 0.12, 1.9);
chipKick(88.0, 0.34, 0.22);

// =========================================================================
// Master: fades + peak normalization + loudness + MP3
// =========================================================================
const FADE_IN = 0.5;
const FADE_OUT = 1.5;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = 1;
  if (t < FADE_IN) g *= 0.5 - 0.5 * Math.cos((Math.PI * t) / FADE_IN);
  const fo = DUR - t;
  if (fo < FADE_OUT) g *= 0.5 - 0.5 * Math.cos((Math.PI * fo) / FADE_OUT);
  L[i] *= g;
  R[i] *= g;
}
let peak = 0;
for (let i = 0; i < N; i++) {
  const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
  if (a > peak) peak = a;
}
const targetPeak = 0.891; // -1 dBFS before loudnorm
const gain = targetPeak / (peak || 1);
console.log(`raw peak ${peak.toFixed(4)} -> gain ${gain.toFixed(4)}`);

const pcm = Buffer.alloc(44 + N * 4);
pcm.write("RIFF", 0);
pcm.writeUInt32LE(36 + N * 4, 4);
pcm.write("WAVE", 8);
pcm.write("fmt ", 12);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24);
pcm.writeUInt32LE(SR * 4, 28);
pcm.writeUInt16LE(4, 32);
pcm.writeUInt16LE(16, 34);
pcm.write("data", 36);
pcm.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  const l = Math.max(-1, Math.min(1, L[i] * gain));
  const r = Math.max(-1, Math.min(1, R[i] * gain));
  pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  pcm.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
const wavPath = path.join(os.tmpdir(), "silverchat-16bit-celebration.wav");
const mp3Path = path.join(outDir, "silverchat-16bit-celebration.mp3");
writeFileSync(wavPath, pcm);
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-loglevel",
    "error",
    "-i",
    wavPath,
    "-af",
    "loudnorm=I=-16:TP=-3:LRA=9",
    "-codec:a",
    "libmp3lame",
    "-b:a",
    "320k",
    "-ar",
    String(SR),
    mp3Path,
  ],
  { stdio: "inherit" },
);
rmSync(wavPath, { force: true });
console.log(`wrote ${mp3Path}`);
