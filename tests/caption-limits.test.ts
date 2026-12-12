import assert from "node:assert/strict";
import test from "node:test";
import { captionMaxLengthFor, clampCaption } from "../src/features/messages/lib/captionLimits.ts";

test("a file-first attachment caps its caption at 200", () => {
  assert.equal(captionMaxLengthFor("file"), 200);
  assert.equal(captionMaxLengthFor(undefined), 200);
});

test("media-first attachments cap their caption at 500", () => {
  assert.equal(captionMaxLengthFor("image"), 500);
  assert.equal(captionMaxLengthFor("video"), 500);
  assert.equal(captionMaxLengthFor("audio"), 500);
});

test("clampCaption truncates an existing caption when the limit shrinks", () => {
  assert.equal(clampCaption("x".repeat(300), 200).length, 200);
  assert.equal(clampCaption("x".repeat(200), 200), "x".repeat(200));
});

test("clampCaption never ends with a lone high surrogate", () => {
  const splitPair = `${"🙂".repeat(99)}a🙂`;
  assert.equal(splitPair.length, 201);
  assert.equal(clampCaption(splitPair, 200), `${"🙂".repeat(99)}a`);
});
