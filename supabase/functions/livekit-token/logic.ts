// Pure token decision rules for the LiveKit Edge Function. No Deno imports so
// the Node test runner can exercise every branch (tests/livekit-token-logic.ts).

export const MAX_JOINED_PARTICIPANTS = 8;

export type CallScope = "direct" | "group" | "self";
export type ParticipantState = "ringing" | "joined" | "left" | "declined" | "missed";

export interface TokenInput {
  callStatus: string;
  callScope: CallScope;
  participantState: ParticipantState | null;
  joinedCount: number;
  isChatMember: boolean;
}

export type TokenVerdict =
  | { ok: true; ttl: string }
  | { ok: false; status: number; error: string };

/** Group calls can run for hours; the token is bound to the room, which stops
 * existing when the call ends. Direct calls keep the shorter lifetime. */
export function tokenTtl(scope: CallScope): string {
  return scope === "group" ? "4h" : "15m";
}

export function decideToken(input: TokenInput): TokenVerdict {
  if (!input.isChatMember) {
    return { ok: false, status: 403, error: "not a chat member" };
  }
  if (input.callStatus !== "ringing" && input.callStatus !== "answered") {
    return { ok: false, status: 400, error: "call not active" };
  }
  if (input.participantState !== "ringing" && input.participantState !== "joined") {
    return { ok: false, status: 403, error: "not invited to this call" };
  }
  // A joined participant is reconnecting; only new joiners respect the cap.
  if (input.participantState === "ringing" && input.joinedCount >= MAX_JOINED_PARTICIPANTS) {
    return { ok: false, status: 409, error: "call is full" };
  }
  return { ok: true, ttl: tokenTtl(input.callScope) };
}
