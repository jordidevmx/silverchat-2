import assert from "node:assert/strict";
import test from "node:test";
import { buildGroupTiles } from "../src/features/calls/lib/callTiles.ts";
import type { CallMember } from "../src/features/calls/types.ts";

const member = (id: string, patch: Partial<CallMember> = {}): CallMember => ({
  id,
  profile: null,
  videoTrack: null,
  audioTrack: null,
  cameraOn: false,
  micMuted: false,
  audioLevel: 0,
  joinedAt: 1,
  ...patch,
});

test("the self tile comes first and uses local media", () => {
  const localTrack = { kind: "video" } as never;
  const tiles = buildGroupTiles({
    participants: {
      a: member("a", {
        profile: { id: "a", display_name: "Ana" },
        audioLevel: 12,
        micMuted: true,
      }),
    },
    selfId: "me",
    selfProfile: { id: "me", display_name: "Me", avatar_url: "https://x/y.png" },
    localVideoTrack: localTrack,
    isMicEnabled: false,
  });

  const [self, remote] = tiles;
  assert.ok(self);
  assert.ok(remote);
  assert.equal(tiles.length, 2);
  assert.equal(self.id, "me");
  assert.equal(self.isSelf, true);
  assert.equal(self.videoTrack, localTrack);
  assert.equal(self.micMuted, true);
  assert.equal(self.participant.display_name, "Me");
  assert.equal(remote.id, "a");
  assert.equal(remote.displayName, "Ana");
  assert.equal(remote.micMuted, true);
  assert.equal(remote.audioLevel, 12);
  assert.equal(remote.isSelf, false);
});

test("remote tiles follow join order and fall back cleanly without a profile", () => {
  const tiles = buildGroupTiles({
    participants: {
      late: member("late", { joinedAt: 30 }),
      early: member("early", { joinedAt: 10, profile: { id: "early", display_name: "Eve" } }),
      unknown: member("unknown", { joinedAt: 20 }),
    },
    selfId: null,
    selfProfile: null,
    localVideoTrack: null,
    isMicEnabled: true,
  });

  const [early, unknown] = tiles;
  assert.ok(early);
  assert.ok(unknown);
  assert.deepEqual(
    tiles.map((tile) => tile.id),
    ["early", "unknown", "late"],
  );
  assert.equal(early.displayName, "Eve");
  assert.equal(unknown.displayName, "");
  assert.equal(unknown.participant.id, "unknown");
});

test("a stale self entry in the participant map never duplicates the tile", () => {
  const tiles = buildGroupTiles({
    participants: { me: member("me") },
    selfId: "me",
    selfProfile: { id: "me", display_name: "Me" },
    localVideoTrack: null,
    isMicEnabled: true,
  });

  const [self] = tiles;
  assert.ok(self);
  assert.equal(tiles.length, 1);
  assert.equal(self.isSelf, true);
});
