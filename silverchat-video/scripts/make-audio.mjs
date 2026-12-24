// Builds the original chiptune SFX and the 90-second soundtrack master
// (Pixabay chiptune track mixed with the synthesized SFX cues, faded in/out).
// Usage: node silverchat-video/scripts/make-audio.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const audioDir = path.join(projectRoot, "assets", "audio");
mkdirSync(audioDir, { recursive: true });

const SR = 44100;
const DURATION = 90;
const TOTAL_SAMPLES = SR * DURATION;

// ---- Tiny synthesizer ----
function makeBuffer(seconds) {
  const samples = Math.ceil(seconds * SR);
  return new Float64Array(samples);
}

function envelope(t, duration, attack = 0.006, release = 0.09) {
  if (t < 0 || t > duration) return 0;
  const a = Math.min(1, t / attack);
  const r = Math.max(0, Math.min(1, (duration - t) / release));
  return a * r;
}

function addTone(
  buf,
  {
    start = 0,
    duration,
    freq,
    wave = "square",
    gain = 0.5,
    decay = 1,
    attack,
    release,
    slideTo,
    vibrato = 0,
  },
) {
  const begin = Math.floor(start * SR);
  const count = Math.floor(duration * SR);
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const idx = begin + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const f = slideTo ? freq + (slideTo - freq) * (i / count) : freq;
    let freqNow = f;
    if (vibrato) freqNow *= 1 + Math.sin(2 * Math.PI * vibrato * t) * 0.025;
    phase += (2 * Math.PI * freqNow) / SR;
    let v = 0;
    switch (wave) {
      case "square":
        v = Math.sin(phase) >= 0 ? 1 : -1;
        break;
      case "triangle":
        v = (2 / Math.PI) * Math.asin(Math.sin(phase));
        break;
      case "saw":
        v = ((phase / Math.PI) % 2) - 1;
        break;
      default:
        v = Math.sin(phase);
    }
    const env = envelope(t, duration, attack ?? 0.006, release ?? 0.08);
    const dec = decay === 1 ? 1 : Math.exp(-decay * t);
    buf[idx] += v * env * dec * gain;
  }
}

function addNoiseSweep(
  buf,
  { start = 0, duration = 0.5, gain = 0.35, from = 0.02, to = 0.22, seed = 12345 },
) {
  const begin = Math.floor(start * SR);
  const count = Math.floor(duration * SR);
  let state = seed >>> 0;
  let low = 0;
  for (let i = 0; i < count; i++) {
    const idx = begin + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / count;
    state = (1664525 * state + 1013904223) >>> 0;
    const white = (state / 0xffffffff) * 2 - 1;
    const cutoff = from + (to - from) * Math.sin(Math.PI * t);
    low += cutoff * (white - low);
    const env = Math.sin(Math.PI * t) ** 1.4;
    buf[idx] += low * env * gain;
  }
}

function noteFreq(semitonesFromA4) {
  return 440 * 2 ** (semitonesFromA4 / 12);
}

// ---- SFX definitions ----
function makeCoin() {
  const buf = makeBuffer(0.42);
  const b5 = noteFreq(11); // B5
  const e6 = noteFreq(19); // E6
  addTone(buf, { start: 0, duration: 0.09, freq: b5, wave: "square", gain: 0.32, decay: 6 });
  addTone(buf, { start: 0.08, duration: 0.32, freq: e6, wave: "square", gain: 0.3, decay: 7 });
  addTone(buf, { start: 0.08, duration: 0.32, freq: e6 * 2, wave: "sine", gain: 0.1, decay: 9 });
  return buf;
}

function makeCombo() {
  const buf = makeBuffer(0.9);
  const notes = [0, 4, 7, 12, 16, 19]; // C major arpeggio from C5 (A4 + 3)
  const base = noteFreq(3);
  notes.forEach((semi, index) => {
    const freq = base * 2 ** (semi / 12);
    addTone(buf, {
      start: index * 0.11,
      duration: 0.2,
      freq,
      wave: "square",
      gain: 0.2 + index * 0.02,
      decay: 5,
    });
    addTone(buf, {
      start: index * 0.11,
      duration: 0.16,
      freq: freq * 2,
      wave: "triangle",
      gain: 0.08,
      decay: 7,
    });
  });
  return buf;
}

function makeLevelClear() {
  const buf = makeBuffer(2.2);
  const base = noteFreq(3); // C5
  const melody = [
    [0, 0, 0.2],
    [0.14, 4, 0.2],
    [0.28, 7, 0.2],
    [0.42, 12, 0.34],
    [0.74, 7, 0.18],
    [0.9, 12, 0.2],
    [1.06, 16, 0.22],
    [1.24, 19, 0.42],
    [1.62, 24, 0.55],
  ];
  for (const [start, semi, duration] of melody) {
    const freq = base * 2 ** (semi / 12);
    addTone(buf, { start, duration, freq, wave: "square", gain: 0.22, decay: 1.6 });
    addTone(buf, { start, duration, freq: freq * 1.5, wave: "triangle", gain: 0.09, decay: 2.2 });
    addTone(buf, { start, duration, freq: freq / 2, wave: "triangle", gain: 0.1, decay: 1.2 });
  }
  // Sparkle tail
  [24, 28, 31, 36].forEach((semi, i) => {
    addTone(buf, {
      start: 1.7 + i * 0.06,
      duration: 0.35,
      freq: base * 2 ** (semi / 12),
      wave: "sine",
      gain: 0.08,
      decay: 6,
    });
  });
  return buf;
}

function makePhone() {
  const buf = makeBuffer(1.25);
  for (const start of [0, 0.62]) {
    addTone(buf, {
      start,
      duration: 0.44,
      freq: 440,
      wave: "sine",
      gain: 0.22,
      attack: 0.02,
      release: 0.04,
    });
    addTone(buf, {
      start,
      duration: 0.44,
      freq: 480,
      wave: "sine",
      gain: 0.2,
      attack: 0.02,
      release: 0.04,
    });
    // Gating tremolo
    for (let i = 0; i < Math.floor(0.44 * SR); i++) {
      const idx = Math.floor(start * SR) + i;
      const gate = 0.65 + 0.35 * Math.sin(2 * Math.PI * 16 * (i / SR));
      buf[idx] *= gate;
    }
  }
  return buf;
}

function makeWhoosh() {
  const buf = makeBuffer(0.6);
  addNoiseSweep(buf, {
    start: 0,
    duration: 0.58,
    gain: 0.55,
    from: 0.015,
    to: 0.16,
    seed: 0x51c4a7,
  });
  return buf;
}

function floatToWav(buf) {
  const samples = buf.length;
  const out = Buffer.alloc(44 + samples * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + samples * 2, 4);
  out.write("WAVE", 8);
  out.write("fmt ", 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    out.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return out;
}

function runFfmpeg(args, input) {
  const result = spawnSync("ffmpeg", args, {
    input,
    maxBuffer: 1024 * 1024 * 256,
    encoding: "buffer",
  });
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed (${result.status}): ${result.stderr?.toString().slice(-800)}`);
  }
  return result.stdout;
}

const sfx = {
  coin: makeCoin(),
  combo: makeCombo(),
  "level-clear": makeLevelClear(),
  phone: makePhone(),
  whoosh: makeWhoosh(),
};
for (const [name, buf] of Object.entries(sfx)) {
  const file = path.join(audioDir, `sfx-${name}.wav`);
  writeFileSync(file, floatToWav(buf));
  console.log(`wrote sfx-${name}.wav (${(buf.length / SR).toFixed(2)}s)`);
}

// ---- Decode source track & mix ----
const sourcePath = path.join(audioDir, "pixabay-source.mp3");
const raw = runFfmpeg([
  "-v",
  "error",
  "-i",
  sourcePath,
  "-t",
  String(DURATION),
  "-f",
  "s16le",
  "-ac",
  "2",
  "-ar",
  String(SR),
  "-",
]);
const frames = Math.floor(raw.length / 4);
const left = new Float64Array(frames);
const right = new Float64Array(frames);
for (let i = 0; i < frames; i++) {
  left[i] = raw.readInt16LE(i * 4) / 32768;
  right[i] = raw.readInt16LE(i * 4 + 2) / 32768;
}
console.log(`source decoded: ${(frames / SR).toFixed(3)}s`);

// SFX cue grid (120 BPM, beats every 0.5s; cuts land on the grid).
const CUES = [
  [0.0, "whoosh", 0.42],
  [0.5, "coin", 0.34],
  [4.5, "whoosh", 0.44],
  [5.0, "coin", 0.46],
  [10.0, "combo", 0.36],
  [16.5, "whoosh", 0.44],
  [17.0, "coin", 0.46],
  [21.5, "combo", 0.38],
  [27.0, "coin", 0.4],
  [28.5, "whoosh", 0.44],
  [29.0, "coin", 0.46],
  [33.5, "combo", 0.38],
  [40.0, "coin", 0.4],
  [42.5, "whoosh", 0.42],
  [43.0, "coin", 0.46],
  [45.5, "combo", 0.34],
  [52.5, "whoosh", 0.44],
  [53.0, "coin", 0.46],
  [57.5, "combo", 0.36],
  [62.5, "whoosh", 0.44],
  [63.0, "coin", 0.46],
  [66.0, "phone", 0.4],
  [73.5, "phone", 0.36],
  [79.5, "level-clear", 0.5],
  [83.5, "combo", 0.36],
  [86.0, "coin", 0.32],
  [87.0, "whoosh", 0.3],
];

const musicGain = 0.72;
const mixL = new Float64Array(TOTAL_SAMPLES);
const mixR = new Float64Array(TOTAL_SAMPLES);
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const l = i < frames ? left[i] * musicGain : 0;
  const r = i < frames ? right[i] * musicGain : 0;
  mixL[i] += l;
  mixR[i] += r;
}
for (const [at, sfxName, gain] of CUES) {
  const buf = sfx[sfxName];
  const start = Math.floor(at * SR);
  for (let j = 0; j < buf.length; j++) {
    const idx = start + j;
    if (idx >= TOTAL_SAMPLES) break;
    mixL[idx] += buf[j] * gain;
    mixR[idx] += buf[j] * gain * 0.94;
  }
}

// Smooth fades: 1.2s in, 3.0s out (no clicks, no abrupt level jumps).
const fadeIn = 1.2 * SR;
const fadeOut = 3.0 * SR;
const fadeStart = TOTAL_SAMPLES - fadeOut;
let peak = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  let gain = 1;
  if (i < fadeIn) gain *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn);
  if (i > fadeStart) gain *= 0.5 - 0.5 * Math.cos((Math.PI * (TOTAL_SAMPLES - i)) / fadeOut);
  mixL[i] *= gain;
  mixR[i] *= gain;
  peak = Math.max(peak, Math.abs(mixL[i]), Math.abs(mixR[i]));
}
const normalize = peak > 0.92 ? 0.92 / peak : 1;
const outPcm = Buffer.alloc(TOTAL_SAMPLES * 4);
let sumSq = 0;
let clipped = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const l = Math.max(-1, Math.min(1, mixL[i] * normalize));
  const r = Math.max(-1, Math.min(1, mixR[i] * normalize));
  if (Math.abs(mixL[i] * normalize) > 1 || Math.abs(mixR[i] * normalize) > 1) clipped++;
  sumSq += (l * l + r * r) / 2;
  outPcm.writeInt16LE(Math.round(l * 32767), i * 4);
  outPcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
}
console.log(
  `mix: ${(TOTAL_SAMPLES / SR).toFixed(3)}s peak=${peak.toFixed(3)} normalize=${normalize.toFixed(3)} rms=${Math.sqrt(sumSq / TOTAL_SAMPLES).toFixed(3)} clippedSamples=${clipped}`,
);

const mp3Path = path.join(audioDir, "soundtrack-90s.mp3");
runFfmpeg(
  [
    "-v",
    "error",
    "-y",
    "-f",
    "s16le",
    "-ar",
    String(SR),
    "-ac",
    "2",
    "-i",
    "-",
    "-codec:a",
    "libmp3lame",
    "-b:a",
    "192k",
    mp3Path,
  ],
  outPcm,
);
console.log(`wrote ${mp3Path}`);
