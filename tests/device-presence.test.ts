import assert from "node:assert/strict";
import test from "node:test";
import { isPresenceRevoked } from "../src/lib/devices.ts";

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
