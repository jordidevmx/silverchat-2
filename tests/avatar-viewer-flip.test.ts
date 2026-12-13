import assert from "node:assert/strict";
import test from "node:test";
import { circleRadius, computeFlipTransform } from "../src/lib/avatar-viewer-flip.ts";

test("maps the source avatar rectangle onto the centered enlarged rectangle", () => {
  assert.equal(
    computeFlipTransform(
      { x: 0, y: 0, width: 48, height: 48 },
      { x: 150, y: 50, width: 500, height: 500 },
    ),
    "translate(-376px, -276px) scale(0.096, 0.096)",
  );
});

test("identical rectangles produce the identity transform", () => {
  assert.equal(
    computeFlipTransform(
      { x: 10, y: 20, width: 40, height: 40 },
      { x: 10, y: 20, width: 40, height: 40 },
    ),
    "translate(0px, 0px) scale(1, 1)",
  );
});

test("non-uniform scales preserve the source and destination centers", () => {
  assert.equal(
    computeFlipTransform(
      { x: 0, y: 0, width: 100, height: 40 },
      { x: 100, y: 200, width: 200, height: 160 },
    ),
    "translate(-150px, -260px) scale(0.5, 0.25)",
  );
});

test("circleRadius is half the shorter side and never negative", () => {
  assert.equal(circleRadius({ x: 0, y: 0, width: 40, height: 60 }), 20);
  assert.equal(circleRadius({ x: 0, y: 0, width: 0, height: 0 }), 0);
});
