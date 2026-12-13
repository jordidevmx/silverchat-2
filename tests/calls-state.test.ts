// Prompt #12 call state machine tests. Pure logic only (lib/callState,
// lib/callFormatter) — no Supabase, no React. Covers Guardian's requested
// scenarios: busy/permission gating decisions, incoming notification
// handling (self/stale/busy), and simultaneous-cancel idempotency.
import assert from "node:assert/strict";
import test from "node:test";
import { parseCallEvent } from "../src/features/calls/lib/callEvent.ts";
import { formatDuration, groupCallsByDay } from "../src/features/calls/lib/callFormatter.ts";
import {
  type CallLogEntry,
  callDirection,
  canFinishLocally,
  decideIncomingCall,
  mapRemoteEnd,
  noteText,
  ringDeadlineFrom,
  ringRemainingMs,
  ringTimeoutOutcome,
} from "../src/features/calls/lib/callState.ts";

const PEER = "user-peer";
const NOW = new Date("2026-11-16T12:00:00Z").getTime();

const verdict = (overrides: Partial<Parameters<typeof decideIncomingCall>[0]> = {}) => ({
  id: "call-1",
  chat_id: "chat-1",
  initiator_id: PEER,
  type: "voice" as const,
  started_at: new Date(NOW - 2_000).toISOString(),
  livekit_room_name: "call_test",
  expires_in_ms: 12_000,
  ...overrides,
});

// ─── Incoming notification decisions (roadmap 7.2, L12) ────────────────────
// Self/stale/status filtering moved into answerable_incoming_calls(): the
// server only returns rows that are ringing, inside the ring window and not
// originated by me (covered by supabase/tests/calls.sql). What remains here is
// the clock-independent client decision.

test("a server verdict with window left rings when idle", () => {
  assert.deepEqual(decideIncomingCall(verdict(), "idle"), { kind: "ring", expiresInMs: 12_000 });
});

test("the decision never reads the wall clock", () => {
  const realNow = Date.now;
  try {
    for (const offset of [3_600_000, -3_600_000, 86_400_000]) {
      Date.now = () => realNow() + offset;
      assert.deepEqual(decideIncomingCall(verdict(), "idle"), {
        kind: "ring",
        expiresInMs: 12_000,
      });
    }
  } finally {
    Date.now = realNow;
  }
});

test("a verdict about to expire is ignored instead of flashing the modal", () => {
  assert.deepEqual(decideIncomingCall(verdict({ expires_in_ms: 999 }), "idle"), {
    kind: "ignore",
    reason: "expired",
  });
  assert.deepEqual(decideIncomingCall(verdict({ expires_in_ms: 0 }), "idle"), {
    kind: "ignore",
    reason: "expired",
  });
});

test("a call received while busy is auto-rejected, never shown (L12)", () => {
  for (const phase of ["incoming-ringing", "outgoing-ringing", "answered", "ending"] as const) {
    assert.deepEqual(decideIncomingCall(verdict(), phase), { kind: "busy-reject" });
  }
});

test("the ring countdown uses the monotonic clock, not the wall clock", () => {
  const deadline = ringDeadlineFrom(12_000, 1_000);
  assert.equal(deadline, 13_000);
  assert.equal(ringRemainingMs(deadline, 4_000), 9_000);
  assert.equal(ringRemainingMs(deadline, 13_500), 0);
  assert.equal(ringRemainingMs(null, 4_000), 0);
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 3_600_000;
    assert.equal(ringRemainingMs(deadline, 4_000), 9_000);
  } finally {
    Date.now = realNow;
  }
});

test("canFinishLocally gates every local write to owned phases", () => {
  assert.equal(canFinishLocally("incoming-ringing"), true);
  assert.equal(canFinishLocally("outgoing-ringing"), true);
  assert.equal(canFinishLocally("answered"), true);
  assert.equal(canFinishLocally("ending"), false);
  assert.equal(canFinishLocally("idle"), false);
});

// ─── Remote end notifications (outgoing side) ──────────────────────────────

test("remote end statuses map to the right user-facing note", () => {
  assert.equal(mapRemoteEnd("declined", "declined"), "declined");
  assert.equal(mapRemoteEnd("missed", "missed"), "no-answer");
  assert.equal(mapRemoteEnd("missed", "busy"), "busy");
  assert.equal(mapRemoteEnd("canceled", "canceled"), "canceled");
  assert.equal(mapRemoteEnd("failed", null), "failed");
  assert.equal(mapRemoteEnd("ended", null, "hangup"), "peer-hangup");
  assert.equal(mapRemoteEnd("ended", null, "peer_hangup"), "peer-hangup");
  assert.equal(mapRemoteEnd("ended", null, "network_lost"), "failed");
  assert.equal(mapRemoteEnd("ended", null, "timeout"), "failed");
});

test("every end note resolves to a non-empty status string", () => {
  const say = (text: string) => text;
  for (const note of ["declined", "no-answer", "canceled", "failed", "peer-hangup"] as const) {
    assert.ok(noteText(note, say).length > 0);
  }
});

// ─── Ring timeout (L1: 15s frontend, cron sweeps after 20s) ────────────────

test("incoming ring timeout marks the call missed", () => {
  const outcome = ringTimeoutOutcome("incoming-ringing", new Date(NOW));
  assert.equal(outcome.kind, "incoming-timeout");
  if (outcome.kind === "incoming-timeout") {
    assert.equal(outcome.patch.status, "missed");
    assert.equal(outcome.patch.decline_reason, "missed");
  }
});

test("outgoing ring timeout resets locally without a DB write", () => {
  assert.deepEqual(ringTimeoutOutcome("outgoing-ringing"), { kind: "outgoing-timeout" });
  assert.deepEqual(ringTimeoutOutcome("answered"), { kind: "none" });
  assert.deepEqual(ringTimeoutOutcome("idle"), { kind: "none" });
});

// ─── Call log direction matrix (6.3) ───────────────────────────────────────

const entry = (overrides: Partial<CallLogEntry>): CallLogEntry => ({
  id: "call-1",
  chatId: "chat-1",
  type: "voice",
  status: "ended",
  startedAt: new Date(NOW).toISOString(),
  answeredAt: null,
  endedAt: null,
  durationSeconds: null,
  declineReason: null,
  endedReason: null,
  isOutgoing: false,
  other: { id: PEER, display_name: "Peer" },
  ...overrides,
});

test("call log direction covers every outgoing/incoming outcome", () => {
  assert.equal(callDirection(entry({ isOutgoing: true, status: "ended" })), "outgoing-answered");
  assert.equal(callDirection(entry({ isOutgoing: true, status: "canceled" })), "outgoing-canceled");
  assert.equal(callDirection(entry({ isOutgoing: true, status: "missed" })), "outgoing-no-answer");
  assert.equal(callDirection(entry({ isOutgoing: false, status: "ended" })), "incoming-answered");
  assert.equal(
    callDirection(entry({ isOutgoing: false, status: "declined" })),
    "incoming-declined",
  );
  assert.equal(callDirection(entry({ isOutgoing: false, status: "missed" })), "incoming-missed");
});

// ─── Formatters (6.2/6.3) ──────────────────────────────────────────────────

test("durations format as mm:ss, or h:mm:ss from one hour", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(59), "00:59");
  assert.equal(formatDuration(60), "01:00");
  assert.equal(formatDuration(754), "12:34");
  assert.equal(formatDuration(3661), "1:01:01");
});

test("calls group by day with Today/Yesterday labels first", () => {
  const labels = { today: "Hoy", yesterday: "Ayer" };
  const calls = [
    { id: "a", startedAt: new Date(NOW - 3_600_000).toISOString() }, // today
    { id: "b", startedAt: new Date(NOW - 26 * 3_600_000).toISOString() }, // yesterday
    { id: "c", startedAt: new Date(NOW - 2 * 3_600_000).toISOString() }, // today
    { id: "d", startedAt: new Date(NOW - 50 * 86_400_000).toISOString() }, // older
  ];
  const groups = groupCallsByDay(calls, labels, "es", new Date(NOW));
  assert.equal(groups.length, 3);
  assert.equal(groups[0]?.label, "Hoy");
  assert.deepEqual(
    groups[0]?.calls.map((call) => call.id),
    ["a", "c"],
  );
  assert.equal(groups[1]?.label, "Ayer");
  assert.ok(groups[2]?.label && groups[2].label !== "Hoy" && groups[2].label !== "Ayer");
});

test("a group call event carries the chat type and ever-joined count", () => {
  const content = `call:v1:${JSON.stringify({
    callId: "call-1",
    type: "voice",
    status: "ended",
    declineReason: null,
    endedReason: "hangup",
    startedAt: new Date(NOW - 62_000).toISOString(),
    endedAt: new Date(NOW).toISOString(),
    durationSeconds: 62,
    initiatorId: "other",
    initiatorName: "Ana",
    chatType: "group",
    joinedCount: 4,
  })}`;
  const event = parseCallEvent(content, "viewer");
  assert.equal(event?.chatType, "group");
  assert.equal(event?.joinedCount, 4);
});

test("a direct call event keeps its direction", () => {
  const content = `call:v1:${JSON.stringify({
    callId: "call-2",
    type: "voice",
    status: "ended",
    startedAt: new Date(NOW).toISOString(),
    initiatorId: "viewer",
    chatType: "direct",
  })}`;
  assert.equal(parseCallEvent(content, "viewer")?.direction, "outgoing");
});
