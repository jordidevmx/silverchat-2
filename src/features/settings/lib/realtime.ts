export interface BlockRealtimePayload {
  eventType?: string;
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
}

export interface BlockRealtimeEffect {
  refresh: boolean;
  blockedBy: string | null;
  unblockedBy: string | null;
}

const idle: BlockRealtimeEffect = { refresh: false, blockedBy: null, unblockedBy: null };

/** True only when this browser's device row was explicitly revoked. */
export function isRevokedDeviceEvent(payload: BlockRealtimePayload, fingerprint: string): boolean {
  const row = payload.new;
  if (!row || !fingerprint) return false;
  return row.device_fingerprint === fingerprint && typeof row.revoked_at === "string";
}

/** Decide which side of a block event the current user is on. */
export function readBlockRealtimeEvent(
  payload: BlockRealtimePayload,
  userId: string,
): BlockRealtimeEffect {
  const row = payload.new ?? payload.old;
  if (!row) return idle;
  const blockerId = typeof row.blocker_id === "string" ? row.blocker_id : null;
  const blockedId = typeof row.blocked_id === "string" ? row.blocked_id : null;
  if (!blockerId || !blockedId) return idle;
  if (blockerId !== userId && blockedId !== userId) return idle;
  if (blockedId !== userId) return { refresh: true, blockedBy: null, unblockedBy: null };
  if (payload.eventType === "DELETE") {
    return { refresh: true, blockedBy: null, unblockedBy: blockerId };
  }
  return { refresh: true, blockedBy: blockerId, unblockedBy: null };
}
