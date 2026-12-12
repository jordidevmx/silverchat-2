import assert from "node:assert/strict";
import test from "node:test";
// Import the pure module directly: storyColors.ts loads the app-level avatar
// alias, which Node's stripped test runner cannot resolve.
import {
  hexToHsl,
  hslToHex,
  normalizeStoryHex,
  storyTextColor,
} from "../src/features/novedades/lib/storyColorMath.ts";

test("normalizeStoryHex accepts 3 and 6 digit hex and rejects other values", () => {
  assert.equal(normalizeStoryHex("#abc"), "#aabbcc");
  assert.equal(normalizeStoryHex("8B5CF6"), "#8b5cf6");
  assert.equal(normalizeStoryHex("  #F8FAFC  "), "#f8fafc");
  assert.equal(normalizeStoryHex("#12345"), null);
  assert.equal(normalizeStoryHex("linear-gradient(red, blue)"), null);
});

test("hexToHsl converts primary colors and rejects invalid input", () => {
  assert.deepEqual(hexToHsl("#ff0000"), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hexToHsl("#00ff00"), { h: 120, s: 100, l: 50 });
  assert.deepEqual(hexToHsl("#0000ff"), { h: 240, s: 100, l: 50 });
  assert.deepEqual(hexToHsl("#808080"), { h: 0, s: 0, l: 50 });
  assert.equal(hexToHsl("not-a-color"), null);
});

test("hslToHex converts HSL values and clamps the hue", () => {
  assert.equal(hslToHex(0, 100, 50), "#ff0000");
  assert.equal(hslToHex(120, 100, 50), "#00ff00");
  assert.equal(hslToHex(240, 100, 50), "#0000ff");
  assert.equal(hslToHex(360, 100, 50), "#ff0000");
  assert.equal(hslToHex(0, 0, 0), "#000000");
  assert.equal(hslToHex(0, 0, 100), "#ffffff");
});

test("storyTextColor picks the readable ink for solid backgrounds", () => {
  assert.equal(storyTextColor("#111111"), "#ffffff");
  assert.equal(storyTextColor("#f8fafc"), "#0b0d12");
  assert.equal(storyTextColor("#808080"), "#0b0d12");
  assert.equal(storyTextColor("linear-gradient(135deg, #111, #222)"), "#ffffff");
});
