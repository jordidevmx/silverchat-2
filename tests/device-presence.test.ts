import assert from "node:assert/strict";
import test from "node:test";
import { isPresenceRevoked, shouldKickDevice } from "../src/lib/devices.ts";

test("presence without a device row is not a revocation", () => {
  assert.equal(isPresenceRevoked(null), false);
  assert.equal(isPresenceRevoked(undefined), false);
});

test("a live row is not revoked", () => {
  assert.equal(isPresenceRevoked({ revoked_at: null }), false);
});

test("a tombstoned row is revoked", () => {
  assert.equal(isPresenceRevoked({ revoked_at: "2026-12-13T00:00:00Z" }), true);
});

test("a matched live row never kicks the device", () => {
  assert.equal(shouldKickDevice([{ id: "row" }], null), false);
  assert.equal(shouldKickDevice([{ id: "row" }], { revoked_at: "2026-12-13T00:00:00Z" }), false);
});

test("a missing or legacy row never kicks the device", () => {
  assert.equal(shouldKickDevice([], null), false);
  assert.equal(shouldKickDevice([], undefined), false);
  assert.equal(shouldKickDevice(null, { revoked_at: null }), false);
});

test("only an explicit tombstone after an empty update kicks the device", () => {
  assert.equal(shouldKickDevice([], { revoked_at: "2026-12-13T00:00:00Z" }), true);
  assert.equal(shouldKickDevice(null, { revoked_at: "2026-12-13T00:00:00Z" }), true);
});
