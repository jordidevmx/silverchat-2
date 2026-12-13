import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-provider";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { supabase } from "@/lib/supabase";
import { type UserEvent, userEventInvalidations } from "../lib/userEvents";

interface UserEventRow extends UserEvent {
  id: string;
  created_at: string;
  read_at: string | null;
}

/** Catches up unread per-user events and processes new ones live. */
export function useUserEvents(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();
  const processed = useRef(new Set<string>());

  const process = (row: UserEventRow) => {
    if (!row.id || processed.current.has(row.id)) return;
    processed.current.add(row.id);
    for (const queryKey of userEventInvalidations(row, uid)) {
      void cache.invalidateQueries({ queryKey });
    }
    void supabase
      .from("user_events")
      .update({ read_at: new Date().toISOString() })
      .eq("id", row.id)
      .is("read_at", null);
  };

  const catchUp = async () => {
    if (!uid) return;
    const { data, error } = await supabase
      .from("user_events")
      .select("*")
      .is("read_at", null)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error || !data) return;
    for (const row of data as UserEventRow[]) process(row);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: catch-up is intentionally scoped to the current uid.
  useEffect(() => {
    if (!uid) return;
    void catchUp().catch(() => undefined);
  }, [uid]);

  useRealtimeChannel(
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
          if (row) process(row);
        },
      },
    ],
    {
      enabled: Boolean(uid),
      onRefresh: () => void catchUp().catch(() => undefined),
    },
  );
}
