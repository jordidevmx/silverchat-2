// Group-call rules and participant selectors. Pure logic only.
import assert from "node:assert/strict";
import test from "node:test";
import { primaryRemoteVideo, remoteVideoCount } from "../src/features/calls/lib/callSelectors.ts";
import {
  canJoinCall,
  gridLayout,
  MAX_GROUP_SELECTION,
  orderedMembers,
  ringTargets,
  shouldShowJoinBanner,
} from "../src/features/calls/lib/groupCall.ts";
import type { CallMember } from "../src/features/calls/types.ts";

const member = (id: string, joinedAt: number, video = false): CallMember => ({
  id,
  profile: null,
  videoTrack: video ? ({ kind: "video" } as never) : null,
  audioTrack: null,
  cameraOn: video,
  micMuted: false,
  audioLevel: 0,
  joinedAt,
});

test("canJoinCall allows seven joined and rejects eight", () => {
  assert.equal(canJoinCall(7), true);
  assert.equal(canJoinCall(8), false);
});

test("a small group rings everyone except the initiator", () => {
  assert.deepEqual(ringTargets({ members: ["a", "b", "c"], selfId: "a", selected: null }), {
    ok: true,
    targets: ["b", "c"],
  });
});

test("a group above 20 members requires a selection", () => {
  const members = ["a", ...Array.from({ length: 20 }, (_, i) => `m${i}`)];
  assert.deepEqual(ringTargets({ members, selfId: "a", selected: null }), {
    ok: false,
    reason: "selection-required",
  });
});

test("a selection of eight is rejected", () => {
  const members = ["a", ...Array.from({ length: 8 }, (_, i) => `m${i}`)];
  assert.deepEqual(ringTargets({ members, selfId: "a", selected: members.slice(1) }), {
    ok: false,
    reason: "too-many",
  });
});

test("a selection containing a non-member is rejected", () => {
  assert.deepEqual(ringTargets({ members: ["a", "b"], selfId: "a", selected: ["b", "z"] }), {
    ok: false,
    reason: "not-member",
  });
});

test("a valid selection rings exactly those people", () => {
  const members = ["a", "b", "c", "d"];
  assert.deepEqual(ringTargets({ members, selfId: "a", selected: ["d", "b"] }), {
    ok: true,
    targets: ["d", "b"],
  });
});

test("MAX_GROUP_SELECTION leaves one of the eight slots to the initiator", () => {
  assert.equal(MAX_GROUP_SELECTION, 7);
});

test("gridLayout covers one to eight tiles", () => {
  assert.deepEqual(gridLayout(1), { columns: 1, rows: 1 });
  assert.deepEqual(gridLayout(2), { columns: 2, rows: 1 });
  assert.deepEqual(gridLayout(3), { columns: 2, rows: 2 });
  assert.deepEqual(gridLayout(4), { columns: 2, rows: 2 });
  assert.deepEqual(gridLayout(5), { columns: 3, rows: 2 });
  assert.deepEqual(gridLayout(6), { columns: 3, rows: 2 });
  assert.deepEqual(gridLayout(8), { columns: 4, rows: 2 });
});

test("orderedMembers is stable by join time then id", () => {
  const participants = {
    c: member("c", 200),
    a: member("a", 100),
    b: member("b", 100),
  };
  assert.deepEqual(
    orderedMembers(participants).map((m) => m.id),
    ["a", "b", "c"],
  );
});

test("primaryRemoteVideo ignores audio-only participants and self", () => {
  const state = {
    participants: {
      b: member("b", 100),
      c: member("c", 200, true),
    },
    selfId: "a",
  };
  assert.equal(remoteVideoCount(state), 1);
  assert.deepEqual(primaryRemoteVideo(state), { kind: "video" });
});

test("the join banner shows only in a group while this client is idle", () => {
  assert.equal(shouldShowJoinBanner({ chatType: "group", phase: "idle" }), true);
  assert.equal(shouldShowJoinBanner({ chatType: "group", phase: "answered" }), false);
  assert.equal(shouldShowJoinBanner({ chatType: "direct", phase: "idle" }), false);
});
