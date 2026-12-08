import assert from "node:assert/strict";
import test from "node:test";
import { formatParticipantCount } from "../src/features/calls/lib/participantCount.ts";

test("one participant is singular in both languages", () => {
  assert.equal(formatParticipantCount(1, "en"), "1 participant");
  assert.equal(formatParticipantCount(1, "es"), "1 participante");
});

test("zero and many use the plural form", () => {
  assert.equal(formatParticipantCount(0, "en"), "0 participants");
  assert.equal(formatParticipantCount(5, "en"), "5 participants");
  assert.equal(formatParticipantCount(0, "es"), "0 participantes");
  assert.equal(formatParticipantCount(5, "es"), "5 participantes");
});

test("negative or fractional counts are clamped", () => {
  assert.equal(formatParticipantCount(-3, "en"), "0 participants");
  assert.equal(formatParticipantCount(2.7, "es"), "2 participantes");
});
