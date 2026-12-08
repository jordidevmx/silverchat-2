// Pure group-call rules shared by the header, the picker, the grid and the
// tests. No React, no Supabase, no LiveKit runtime imports.
import type { CallMember, CallPhase } from "../types.ts";

/** Joined participants, initiator included. */
export const MAX_GROUP_PARTICIPANTS = 8;
/** Groups up to this size ring every member; larger groups name invitees. */
export const GROUP_RING_ALL_LIMIT = 20;
/** The initiator occupies one of the eight slots. */
export const MAX_GROUP_SELECTION = MAX_GROUP_PARTICIPANTS - 1;

export type RingTargetResult =
  | { ok: true; targets: string[] }
  | { ok: false; reason: "selection-required" | "too-many" | "empty" | "not-member" };

/** Decide who to ring for a group call. Mirrors start_call's validation so the
 * picker can disable the start button before the server rejects it. */
export function ringTargets(input: {
  members: string[];
  selfId: string;
  selected: string[] | null;
}): RingTargetResult {
  const others = input.members.filter((id) => id !== input.selfId);
  const chosen = input.selected && input.selected.length > 0 ? input.selected : null;
  if (chosen) {
    if (chosen.length > MAX_GROUP_SELECTION) return { ok: false, reason: "too-many" };
    if (chosen.some((id) => !others.includes(id))) return { ok: false, reason: "not-member" };
    return { ok: true, targets: chosen };
  }
  if (input.members.length > GROUP_RING_ALL_LIMIT)
    return { ok: false, reason: "selection-required" };
  if (others.length === 0) return { ok: false, reason: "empty" };
  return { ok: true, targets: others };
}

export function canJoinCall(joinedCount: number): boolean {
  return joinedCount < MAX_GROUP_PARTICIPANTS;
}

/** Tile layout for the fullscreen grid. CSS still adapts to the container;
 * this drives `data-layout` and keeps the pure contract testable. */
export function gridLayout(count: number): { columns: number; rows: number } {
  if (count <= 1) return { columns: 1, rows: 1 };
  if (count === 2) return { columns: 2, rows: 1 };
  if (count <= 4) return { columns: 2, rows: 2 };
  if (count <= 6) return { columns: 3, rows: 2 };
  return { columns: 4, rows: 2 };
}

/** Stable order for the grid and the screen-reader list: the earliest joiner
 * first, ties broken by id, so a re-render never reorders the DOM. */
export function orderedMembers(participants: Record<string, CallMember>): CallMember[] {
  return Object.values(participants).sort((a, b) => {
    const joinedA = a.joinedAt ?? Number.MAX_SAFE_INTEGER;
    const joinedB = b.joinedAt ?? Number.MAX_SAFE_INTEGER;
    if (joinedA !== joinedB) return joinedA - joinedB;
    return a.id.localeCompare(b.id);
  });
}

/** The in-timeline join banner only makes sense in a group while this client
 * is not already in a call. */
export function shouldShowJoinBanner(input: { chatType: string; phase: CallPhase }): boolean {
  return input.chatType === "group" && input.phase === "idle";
}
