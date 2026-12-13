// Pure call state machine (Prompt #12 L7). No React, no Supabase: every rule
// here is unit-tested in tests/calls-state.test.ts.
import {
  type CallParticipant,
  type CallPatch,
  type CallPhase,
  type CallStatus,
  type CallType,
  type IncomingCallVerdict,
  type IncomingDecision,
  MIN_RING_MS,
} from "../types.ts";

/** Resolve the server's verdict on an incoming call into a local action.
 * The verdict only exists for rows Postgres still considers answerable
 * (ringing, inside the ring window, not mine), so there is deliberately no
 * clock comparison here: a wrong wall clock can neither drop a live call nor
 * ring an expired or canceled one. Locked decisions: a call received while
 * busy is auto-rejected as missed/busy (L12) without ever rendering a modal;
 * a verdict about to expire never flashes the modal. */
export function decideIncomingCall(
  verdict: IncomingCallVerdict,
  currentPhase: CallPhase,
): IncomingDecision {
  if (verdict.expires_in_ms < MIN_RING_MS) return { kind: "ignore", reason: "expired" };
  if (currentPhase !== "idle") return { kind: "busy-reject" };
  return { kind: "ring", expiresInMs: verdict.expires_in_ms };
}

/** The phases in which this client still owns a mutable call row. When the
 * phase is idle or ending, a concurrent hangup/decline (including the
 * simultaneous-cancel race) already resolved the call and no patch must be
 * written — the second writer stays a no-op. */
export function canFinishLocally(phase: CallPhase): boolean {
  return phase === "incoming-ringing" || phase === "outgoing-ringing" || phase === "answered";
}

export type RingTimeoutOutcome =
  | { kind: "incoming-timeout"; patch: CallPatch }
  | { kind: "outgoing-timeout" }
  | { kind: "none" };

/** Ring deadline on the monotonic clock. performance.now() is unaffected by
 * wall-clock changes (NTP sync, manual clock edits), so a skewed PC clock can
 * neither shorten nor extend the ring window. */
export function ringDeadlineFrom(
  expiresInMs: number,
  monotonicNow: number = performance.now(),
): number {
  return monotonicNow + expiresInMs;
}

/** Remaining ring window on the monotonic clock; 0 when nothing is ringing. */
export function ringRemainingMs(
  deadline: number | null,
  monotonicNow: number = performance.now(),
): number {
  return deadline === null ? 0 : Math.max(0, deadline - monotonicNow);
}

/** 15s ring timeout (L1). Incoming: mark missed. Outgoing: silently stop
 * ringing locally; the cron marks the DB row missed within 20s. */
export function ringTimeoutOutcome(phase: CallPhase, now: Date = new Date()): RingTimeoutOutcome {
  if (phase === "incoming-ringing") {
    return {
      kind: "incoming-timeout",
      patch: { status: "missed", decline_reason: "missed", ended_at: now.toISOString() },
    };
  }
  if (phase === "outgoing-ringing") return { kind: "outgoing-timeout" };
  return { kind: "none" };
}

export type CallEndedNote =
  | "busy"
  | "declined"
  | "no-answer"
  | "canceled"
  | "failed"
  | "peer-hangup";

/** Local status note for a remotely-ended call (CallProvider renders it via
 * the store note; kept pure so tests cover every notification path). */
export function noteText(note: CallEndedNote, say: (text: string) => string): string {
  switch (note) {
    case "busy":
      return say("Busy");
    case "declined":
      return say("Call declined");
    case "no-answer":
      return say("No answer");
    case "canceled":
      return say("Call canceled");
    case "peer-hangup":
      return say("Call ended");
    case "failed":
      return say("Call failed. Try again.");
  }
}

/** Map a remote UPDATE on my active call to the local "call ended" note. */
export function mapRemoteEnd(
  status: string,
  declineReason: string | null,
  endedReason: string | null = null,
): CallEndedNote {
  if (declineReason === "busy") return "busy";
  if (status === "declined") return "declined";
  if (status === "missed") return "no-answer";
  if (status === "canceled") return "canceled";
  if (endedReason === "hangup" || endedReason === "peer_hangup") return "peer-hangup";
  return "failed";
}

export type CallDirection =
  | "outgoing-answered"
  | "incoming-answered"
  | "incoming-missed"
  | "incoming-declined"
  | "outgoing-canceled"
  | "outgoing-no-answer";

/** Log entry shaped by useCalls (pure view so tests cover the direction
 * matrix without importing Supabase-aware modules). */
export interface CallLogEntry {
  id: string;
  chatId: string;
  type: CallType;
  status: CallStatus;
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  declineReason: string | null;
  endedReason: string | null;
  isOutgoing: boolean;
  canCallBack?: boolean;
  other?: CallParticipant;
  /** Group entries render the chat instead of a single peer. */
  chatType?: "direct" | "group" | "self";
  chatName?: string | null;
  chatAvatar?: string | null;
  /** Distinct people who ever joined. */
  participantCount?: number;
}

/** Log entry direction/state (6.3): which arrow to draw and how to label it. */
export function callDirection(call: { isOutgoing: boolean; status: CallStatus }): CallDirection {
  if (call.isOutgoing) {
    if (call.status === "answered" || call.status === "ended") return "outgoing-answered";
    if (call.status === "canceled") return "outgoing-canceled";
    return "outgoing-no-answer";
  }
  if (call.status === "answered" || call.status === "ended") return "incoming-answered";
  if (call.status === "declined") return "incoming-declined";
  return "incoming-missed";
}
