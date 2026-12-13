import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { SESSION_REVOKED } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
import { getOrCreateDeviceFingerprint } from "@/lib/devices";
import { isLoggingOut } from "@/lib/logout-state";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { isDeviceRevocationEvent, userEventInvalidations } from "../lib/userEvents";
import {
  fetchUnreadUserEvents,
  MAX_CATCH_UP_PAGES,
  markUserEventRead,
  PAGE_SIZE,
  type UserEventRow,
} from "../lib/userEventsService";

/** Catches up unread per-user events and processes new ones live. */
export function useUserEvents(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();
  const processed = useRef(new Set<string>());

  const apply = (row: UserEventRow) => {
    if (!row.id || processed.current.has(row.id)) return false;
    processed.current.add(row.id);
    for (const queryKey of userEventInvalidations(row, uid)) {
      void cache.invalidateQueries({ queryKey });
    }
    if (!isLoggingOut()) {
      const fingerprint = getOrCreateDeviceFingerprint();
      if (fingerprint && isDeviceRevocationEvent(row, fingerprint)) {
        window.dispatchEvent(new Event(SESSION_REVOKED));
      }
    }
    return true;
  };

  const catchUp = async () => {
    if (!uid) return;
    for (let page = 0; page < MAX_CATCH_UP_PAGES; page++) {
      const rows = await fetchUnreadUserEvents(PAGE_SIZE);
      if (rows.length === 0) return;
      for (const row of rows) apply(row);
      await Promise.all(rows.map((row) => markUserEventRead(row.id).catch(() => undefined)));
      if (rows.length < PAGE_SIZE) return;
    }
  };

  const status = useRealtimeChannel(
    `user-events:${uid}`,
    [
      {
        filter: {
          event: "INSERT",
          schema: "public",
          table: "user_events",
          filter: `user_id=eq.${uid}`,
        },
        handler: (payload) => {
          const row = (payload as { new?: UserEventRow }).new;
          if (!row) return;
          if (apply(row)) void markUserEventRead(row.id).catch(() => undefined);
        },
      },
    ],
    { enabled: Boolean(uid), onRefresh: () => void catchUp().catch(() => undefined) },
  );

  // Run only after the channel joins: a SELECT before the subscription could
  // miss an event committed in between. A reconnect also re-enters SUBSCRIBED.
  // biome-ignore lint/correctness/useExhaustiveDependencies: catch-up is scoped to the current uid.
  useEffect(() => {
    if (!uid || status !== "SUBSCRIBED") return;
    void catchUp().catch(() => undefined);
  }, [uid, status]);
}
