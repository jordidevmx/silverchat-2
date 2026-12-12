import assert from "node:assert/strict";
import test from "node:test";
import { captionMaxLengthFor } from "../src/features/messages/lib/captionLimits.ts";

test("a file-first attachment caps its caption at 200", () => {
  assert.equal(captionMaxLengthFor("file"), 200);
  assert.equal(captionMaxLengthFor(undefined), 200);
});

test("media-first attachments cap their caption at 500", () => {
  assert.equal(captionMaxLengthFor("image"), 500);
  assert.equal(captionMaxLengthFor("video"), 500);
  assert.equal(captionMaxLengthFor("audio"), 500);
});
