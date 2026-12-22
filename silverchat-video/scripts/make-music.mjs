// Synthesizes the original "SilverChat Theme": 100 BPM, 90.000 s, 48 kHz stereo.
// Deterministic (seeded PRNG), no samples, no voice. Writes assets/music/silverchat-theme.mp3.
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
const BEAT = 0.6; // 100 BPM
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

// Additive voice. harmonics: [[multiplier, gain, decayRate]]
function voice(t, dur, freq, amp, opts = {}) {
  const {
    pan = 0,
    harmonics = [[1, 1, 0]],
    attack = 0.005,
    release = 0.1,
    detuneL = 0,
    detuneR = 0,
    lfoRate = 0,
    lfoDepth = 0,
  } = opts;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  if (i1 <= i0) return;
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  const total = dur;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    let env = 1;
    if (attack > 0 && lt < attack) env = lt / attack;
    const rt = total - lt;
    if (release > 0 && rt < release) env *= Math.max(0, rt / release);
    if (lfoRate > 0) env *= 1 - lfoDepth * 0.5 + lfoDepth * 0.5 * Math.sin(2 * Math.PI * lfoRate * lt);
    const e = amp * env;
    if (e <= 0) continue;
    let sl = 0;
    let sr = 0;
    for (let h = 0; h < harmonics.length; h++) {
      const [mult, gain, decay] = harmonics[h];
      const d = decay > 0 ? Math.exp(-lt * decay) : 1;
      const base = 2 * Math.PI * freq * mult * lt;
      const phase = base + h * 0.7;
      sl += gain * d * Math.sin(phase + (detuneL * Math.PI * 2 * freq * mult * lt) / 1200);
      sr += gain * d * Math.sin(phase + (detuneR * Math.PI * 2 * freq * mult * lt) / 1200);
    }
    L[i] += sl * e * panL;
    R[i] += sr * e * panR;
  }
}

const PIANO_H = [
  [1, 1, 0.85],
  [2, 0.46, 1.5],
  [3, 0.22, 2.4],
  [4, 0.1, 3.4],
  [5, 0.05, 4.6],
  [6, 0.025, 6],
];
const PAD_H = [
  [1, 1, 0],
  [2, 0.26, 0],
  [3, 0.1, 0],
  [4, 0.04, 0],
];
const PLUCK_H = [
  [1, 1, 6.5],
  [2, 0.34, 9.5],
  [3, 0.14, 13],
];
const BASS_H = [
  [1, 1, 2.2],
  [2, 0.3, 3.8],
  [3, 0.08, 6],
];

function piano(t, dur, m, amp, pan = 0) {
  voice(t, dur, midi(m), amp, {
    pan,
    harmonics: PIANO_H,
    attack: 0.006,
    release: Math.min(0.3, dur * 0.35),
    detuneL: -1.5,
    detuneR: 1.5,
  });
}
function pad(t, dur, notes, amp) {
  for (const m of notes) {
    voice(t, dur, midi(m), amp, {
      pan: -0.35,
      harmonics: PAD_H,
      attack: Math.min(1.2, dur * 0.35),
      release: Math.min(1.3, dur * 0.45),
      detuneL: -5,
      lfoRate: 0.13 + (m % 5) * 0.017,
      lfoDepth: 0.14,
    });
    voice(t, dur, midi(m), amp, {
      pan: 0.35,
      harmonics: PAD_H,
      attack: Math.min(1.2, dur * 0.35),
      release: Math.min(1.3, dur * 0.45),
      detuneR: 5,
      lfoRate: 0.11 + (m % 7) * 0.013,
      lfoDepth: 0.14,
    });
  }
}
function pluck(t, dur, m, amp, pan = 0) {
  voice(t, dur, midi(m), amp, {
    pan,
    harmonics: PLUCK_H,
    attack: 0.004,
    release: Math.min(0.12, dur * 0.3),
  });
}
function bass(t, dur, m, amp) {
  voice(t, dur, midi(m), amp, {
    harmonics: BASS_H,
    attack: 0.012,
    release: Math.min(0.1, dur * 0.35),
  });
}
function sub(t, dur, m, amp) {
  voice(t, dur, midi(m), amp, {
    harmonics: [[1, 1, 3.2]],
    attack: 0.02,
    release: Math.min(0.25, dur * 0.4),
  });
}
function kick(t, amp = 0.5, decay = 9, dur = 0.42) {
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let phase = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const f = 44 + 96 * Math.exp(-lt * 28);
    phase += (2 * Math.PI * f) / SR;
    const env = Math.exp(-lt * decay) * Math.min(1, lt / 0.003);
    const click = noiseAt(i) * Math.exp(-lt * 190) * 0.25;
    const v = (Math.sin(phase) * env + click * Math.min(1, lt / 0.001)) * amp;
    L[i] += v;
    R[i] += v;
  }
}
function hat(t, amp = 0.05, open = false, pan = 0.18) {
  const dur = open ? 0.28 : 0.07;
  const decay = open ? 16 : 95;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  let prev = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const n = noiseAt(i);
    const hp = n - prev;
    prev = n;
    const v = hp * Math.exp(-lt * decay) * Math.min(1, lt / 0.001) * amp;
    L[i] += v * panL;
    R[i] += v * panR;
  }
}
function snare(t, amp = 0.16) {
  const dur = 0.2;
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let lp = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const n = noiseAt(i + 9001);
    lp += (n - lp) * 0.45;
    const bp = lp - noiseAt(i + 4001) * 0.3;
    const v =
      (bp * Math.exp(-lt * 22) * 0.9 + Math.sin(2 * Math.PI * 185 * lt) * Math.exp(-lt * 34) * 0.55) *
      amp *
      Math.min(1, lt / 0.002);
    L[i] += v * 0.96;
    R[i] += v * 1.02;
  }
}
function crash(t, amp = 0.1, dur = 1.5) {
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let prevL = 0;
  let prevR = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const env = Math.exp(-lt * (2.6 + 1.4 / dur)) * Math.min(1, lt / 0.004);
    const nl = noiseAt(i + 123);
    const nr = noiseAt(i + 7777);
    const hl = nl - prevL * 0.92;
    const hr = nr - prevR * 0.92;
    prevL = nl;
    prevR = nr;
    L[i] += hl * env * amp * 0.9;
    R[i] += hr * env * amp * 0.9;
  }
}
function riser(t, dur, amp = 0.12, targetFreq = 1) {
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + dur) * SR));
  let lpL = 0;
  let lpR = 0;
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const p = Math.min(1, lt / dur);
    const coef = 0.02 + 0.35 * p * p;
    lpL += (noiseAt(i + 2000) - lpL) * coef;
    lpR += (noiseAt(i + 5000) - lpR) * coef;
    const env = p * p * amp;
    const tone = Math.sin(2 * Math.PI * (180 + 520 * p * targetFreq) * lt) * 0.18;
    L[i] += (lpL * 1.6 + tone) * env;
    R[i] += (lpR * 1.6 + tone) * env;
  }
}
function boom(t, amp = 0.5) {
  kick(t, amp, 3.2, 1.1);
  const i0 = Math.max(0, Math.floor(t * SR));
  const i1 = Math.min(N, Math.floor((t + 1.6) * SR));
  for (let i = i0; i < i1; i++) {
    const lt = (i - i0) / SR;
    const v = Math.sin(2 * Math.PI * 43 * lt) * Math.exp(-lt * 3.4) * Math.min(1, lt / 0.01) * amp * 0.55;
    L[i] += v;
    R[i] += v;
  }
}

const CHORDS = {
  Am7: { bass: 45, notes: [57, 60, 64, 67] },
  Fmaj7: { bass: 41, notes: [53, 57, 60, 64] },
  Cadd9: { bass: 36, notes: [48, 55, 60, 62, 64] },
  G6: { bass: 43, notes: [55, 59, 62, 64] },
};

// Explicit chord timeline aligned to section changes.
const schedule = [];
function addBars(start, names, barLen, end) {
  let t = start;
  for (const name of names) {
    if (t >= end - 0.01) break;
    const len = Math.min(barLen, end - t);
    schedule.push({ t, len, name });
    t += barLen;
  }
}
addBars(0, ["Am7", "Fmaj7", "Cadd9", "G6", "Am7", "Fmaj7"], 2.4, 13.2);
addBars(13.2, ["Fmaj7", "Cadd9", "G6", "Am7", "Fmaj7", "G6"], 2.4, 27.0);
addBars(27.0, ["Am7", "Fmaj7", "Cadd9", "G6", "Am7", "Fmaj7", "Cadd9", "G6", "Am7", "Fmaj7", "Cadd9", "G6", "Am7", "Fmaj7", "Cadd9"], 2.4, 61.0);
addBars(61.0, ["Fmaj7", "Cadd9", "G6", "Am7"], 2.4, 71.0);
addBars(71.0, ["Am7", "Fmaj7", "G6", "G6"], 2.4, 80.0);
addBars(80.0, ["Cadd9", "Fmaj7", "Cadd9", "Cadd9"], 2.4, 90.0);

function chordAt(t) {
  let found = schedule[0];
  for (const bar of schedule) {
    if (bar.t <= t + 1e-6) found = bar;
    else break;
  }
  return found;
}

// ---- Section A: 0–13.2 piano + pads ----
for (const bar of schedule.filter((b) => b.t < 13.2)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.4, c.notes, 0.075);
  sub(bar.t, Math.min(bar.len + 0.3, 13.2 - bar.t), c.bass, 0.12);
  const pat = [0, 1, 2, 3, 2, 1, 2, 3];
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 13.2 - 0.05) break;
    const idx = pat[s] % c.notes.length;
    const oct = s === 3 || s === 7 ? 12 : 0;
    piano(t, 1.4, c.notes[idx] + oct, 0.2 * (0.78 + rng() * 0.22), (rng() - 0.5) * 0.4);
  }
  piano(bar.t, 2.2, c.notes[c.notes.length - 1] + 12, 0.13, 0.15);
  piano(bar.t + 1.2, 2.0, c.notes[c.notes.length - 2] + 12, 0.1, -0.15);
}

// ---- Section B: 13.2–27.0 pulse ----
for (const bar of schedule.filter((b) => b.t >= 13.2 && b.t < 27.0)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.3, c.notes, 0.06);
  // piano continues softly
  const pat = [0, 1, 2, 3, 2, 1, 2, 3];
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 27.0 - 0.05) break;
    if (s % 2 === 1 && rng() > 0.55) continue;
    const idx = pat[s] % c.notes.length;
    piano(t, 1.2, c.notes[idx] + (s === 3 || s === 7 ? 12 : 0), 0.12 * (0.8 + rng() * 0.2), (rng() - 0.5) * 0.5);
  }
  // eighth-note pluck arpeggio with ping-pong echoes
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 27.0 - 0.05) break;
    const idx = [0, 2, 1, 3, 2, 4, 1, 3][s] % c.notes.length;
    const m = c.notes[idx] + 12;
    const pan = s % 2 === 0 ? -0.35 : 0.35;
    pluck(t, 0.5, m, 0.095, pan);
    pluck(t + 0.3, 0.45, m, 0.032, -pan);
    pluck(t + 0.6, 0.4, m, 0.011, pan);
  }
}
for (let t = 13.2; t < 27.0 - 0.01; t += BEAT) {
  const c = CHORDS[chordAt(t).name];
  sub(t, 0.55, c.bass, 0.15);
  if (t >= 18.0) hat(t + 0.3, 0.028, false, -0.2);
}
riser(24.0, 3.0, 0.075, 1);

// ---- Section C: 27.0–61.0 build with beat ----
crash(27.0, 0.09, 1.8);
for (const bar of schedule.filter((b) => b.t >= 27.0 && b.t < 61.0)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.25, c.notes, 0.05);
  // bar chord stab
  for (const m of c.notes) piano(bar.t, 1.1, m + 12, 0.075, (rng() - 0.5) * 0.5);
  // bass eighth notes
  const bassPat = [0, 0, 7, 0, 0, 7, 12, 7];
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 61.0 - 0.02) break;
    bass(t, 0.27, c.bass + bassPat[s], 0.2 * (s === 0 ? 1.1 : 0.9));
  }
  // pluck sixteenth arpeggio
  for (let s = 0; s < 16; s++) {
    const t = bar.t + s * 0.15;
    if (t >= 61.0 - 0.02) break;
    const idx = [0, 2, 1, 3, 2, 4, 3, 1][s % 8] % c.notes.length;
    const m = c.notes[idx] + 12 + (s % 8 >= 4 ? 12 : 0);
    const pan = s % 2 === 0 ? -0.4 : 0.4;
    pluck(t, 0.32, m, 0.052, pan);
    pluck(t + 0.3, 0.3, m, 0.016, -pan);
  }
}
for (let k = 0; ; k++) {
  const t = 27.0 + k * BEAT;
  if (t >= 61.0 - 0.01) break;
  const c = CHORDS[chordAt(t).name];
  const inBar = k % 4;
  kick(t, 0.42, 9.5, 0.4);
  if (inBar === 1 || inBar === 3) snare(t, 0.13);
  hat(t, 0.045, false, 0.2);
  if (t >= 33.0) hat(t + 0.3, 0.05, true, -0.15);
  if (t >= 39.0) hat(t + 0.15, 0.022, false, 0.25);
}
// E6 cut accents (every 5 beats: 39, 42, 45, 48, 51 s)
for (const t of [39.0, 42.0, 45.0, 48.0]) crash(t, 0.065, 0.9);
crash(51.0, 0.085, 1.4);
riser(58.6, 2.4, 0.07, 1.2);

// ---- Section D: 61.0–71.0 warm drop ----
boom(61.0, 0.3);
for (const bar of schedule.filter((b) => b.t >= 61.0 && b.t < 71.0)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.4, c.notes, 0.095);
  bass(bar.t, Math.min(bar.len, 1.2), c.bass, 0.13);
  bass(bar.t + 1.2, Math.min(bar.len - 1.2, 1.1), c.bass, 0.1);
  const mel = [c.notes[c.notes.length - 1] + 12, c.notes[c.notes.length - 2] + 12, c.notes[c.notes.length - 1] + 12, c.notes[1] + 12];
  for (let q = 0; q < 4; q++) {
    const t = bar.t + q * BEAT;
    if (t >= 71.0 - 0.05) break;
    piano(t, q === 0 ? 2.0 : 1.6, mel[q], q === 0 ? 0.25 : 0.2, (q % 2 === 0 ? -0.18 : 0.18));
  }
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 71.0 - 0.05) break;
    piano(t, 0.9, c.notes[s % c.notes.length] + 12, 0.07, (rng() - 0.5) * 0.6);
  }
}

// ---- Section E: 71.0–80.0 final swell ----
for (const bar of schedule.filter((b) => b.t >= 71.0 && b.t < 80.0)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.3, c.notes, 0.085);
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 80.0 - 0.02) break;
    const idx = [0, 1, 2, 3, 2, 1, 2, 3][s] % c.notes.length;
    piano(t, 1.1, c.notes[idx] + 12, 0.15 * (0.8 + rng() * 0.2), (rng() - 0.5) * 0.4);
    if (t >= 73.4) bass(t, 0.27, c.bass + (s % 2 === 0 ? 0 : 7), 0.14);
    if (t >= 75.8) {
      pluck(t, 0.4, c.notes[idx] + 12, 0.07, s % 2 === 0 ? -0.35 : 0.35);
      pluck(t + 0.3, 0.36, c.notes[idx] + 12, 0.022, s % 2 === 0 ? 0.35 : -0.35);
    }
  }
}
for (let k = 0; ; k++) {
  const t = 71.0 + k * BEAT;
  if (t >= 80.0 - 0.01) break;
  const p = (t - 71.0) / 9;
  kick(t, 0.17 + 0.17 * p, 9.5, 0.4);
  if (t >= 75.8) {
    const inBar = k % 4;
    if (inBar === 1 || inBar === 3) snare(t, 0.085 + 0.04 * p);
    hat(t, 0.038, false, 0.2);
    hat(t + 0.3, 0.036, true, -0.15);
  }
}
riser(77.0, 3.0, 0.12, 1.25);

// ---- Section F: 80.0–90.0 resolve ----
boom(80.0, 0.5);
crash(80.0, 0.15, 2.2);
for (const bar of schedule.filter((b) => b.t >= 80.0)) {
  const c = CHORDS[bar.name];
  pad(bar.t, bar.len + 0.5, c.notes, 0.105);
  for (const m of c.notes) piano(bar.t, 1.3, m + 12, 0.085, (rng() - 0.5) * 0.5);
  for (let s = 0; s < 8; s++) {
    const t = bar.t + s * 0.3;
    if (t >= 88.6) break;
    const idx = [0, 1, 2, 3, 2, 1, 2, 3][s] % c.notes.length;
    piano(t, 1.2, c.notes[idx] + 12, 0.17 * (0.8 + rng() * 0.2), (rng() - 0.5) * 0.4);
    bass(t, 0.27, c.bass + (s % 2 === 0 ? 0 : 7), 0.19);
  }
  for (let s = 0; s < 16; s++) {
    const t = bar.t + s * 0.15;
    if (t >= 88.5) break;
    const idx = [0, 2, 1, 3, 2, 4, 3, 1][s % 8] % c.notes.length;
    const m = c.notes[idx] + 12;
    const pan = s % 2 === 0 ? -0.4 : 0.4;
    pluck(t, 0.32, m, 0.06, pan);
    pluck(t + 0.3, 0.3, m, 0.02, -pan);
  }
}
for (let k = 0; ; k++) {
  const t = 80.0 + k * BEAT;
  if (t >= 88.5 - 0.01) break;
  kick(t, 0.4, 9.5, 0.4);
  if (k % 4 === 1 || k % 4 === 3) snare(t, 0.125);
  hat(t, 0.045, false, 0.2);
  hat(t + 0.3, 0.048, true, -0.15);
}
// final gentle piano notes over the fade
piano(87.2, 2.4, 84, 0.16, 0.1); // C6
piano(88.0, 2.0, 88, 0.13, -0.1); // E6
piano(88.7, 1.3, 91, 0.1, 0); // G6

// ---- Master: fades + peak normalization ----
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
const targetPeak = 0.891; // -1 dBFS
const gain = targetPeak / (peak || 1);
console.log(`raw peak ${peak.toFixed(4)} -> gain ${gain.toFixed(4)}`);

// Soft-knee limiter (deterministic) then write 16-bit WAV.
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
const wavPath = path.join(os.tmpdir(), "silverchat-theme.wav");
const mp3Path = path.join(outDir, "silverchat-theme.mp3");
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
    "loudnorm=I=-16:TP=-2:LRA=9",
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
