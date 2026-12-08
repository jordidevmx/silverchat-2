// LiveKit token decision logic (group calls). Pure so it runs under Node's
// type-stripping test runner; the Deno entry point only loads rows and mints.
import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_JOINED_PARTICIPANTS,
  decideToken,
  tokenTtl,
} from "../supabase/functions/livekit-token/logic.ts";

const base = {
  callStatus: "ringing",
  callScope: "group" as const,
  participantState: "ringing" as const,
  joinedCount: 3,
  isChatMember: true,
};

test("a ringing participant gets a group token", () => {
  assert.deepEqual(decideToken(base), { ok: true, ttl: "4h" });
});

test("a joined participant reconnects even when the call is full", () => {
  assert.deepEqual(
    decideToken({ ...base, participantState: "joined", joinedCount: MAX_JOINED_PARTICIPANTS }),
    { ok: true, ttl: "4h" },
  );
});

test("a ninth ringing joiner is rejected as full", () => {
  assert.deepEqual(decideToken({ ...base, joinedCount: MAX_JOINED_PARTICIPANTS }), {
    ok: false,
    status: 409,
    error: "call is full",
  });
});

test("a non-participant cannot mint a token", () => {
  assert.deepEqual(decideToken({ ...base, participantState: null }), {
    ok: false,
    status: 403,
    error: "not invited to this call",
  });
});

test("a terminal call rejects the token", () => {
  assert.deepEqual(decideToken({ ...base, callStatus: "ended" }), {
    ok: false,
    status: 400,
    error: "call not active",
  });
});

test("a non-member is rejected before anything else", () => {
  assert.deepEqual(decideToken({ ...base, isChatMember: false }), {
    ok: false,
    status: 403,
    error: "not a chat member",
  });
});

test("direct calls keep the 15 minute token, group calls get 4 hours", () => {
  assert.equal(tokenTtl("direct"), "15m");
  assert.equal(tokenTtl("self"), "15m");
  assert.equal(tokenTtl("group"), "4h");
});
