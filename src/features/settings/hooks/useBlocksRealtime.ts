import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-provider";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { invalidateBlockState } from "../hooks/blockCache";
import { readBlockRealtimeEvent } from "../lib/realtime";

/** Keeps both sides of a block in sync, including the blocked user's UI. */
export function useBlocksRealtime(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();

  const handle = (payload: unknown) => {
    const effect = readBlockRealtimeEvent(
      payload as {
        eventType?: string;
        new?: Record<string, unknown>;
        old?: Record<string, unknown>;
      },
      uid,
    );
    if (effect.refresh) void invalidateBlockState(cache, uid);
  };

  useRealtimeChannel(
    `blocks:${uid}`,
    [
      {
        filter: {
          event: "*",
          schema: "public",
          table: "user_blocks",
          filter: `blocked_id=eq.${uid}`,
        },
        handler: handle,
      },
      {
        filter: {
          event: "*",
          schema: "public",
          table: "user_blocks",
          filter: `blocker_id=eq.${uid}`,
        },
        handler: handle,
      },
    ],
    {
      enabled: Boolean(uid),
      onRefresh: () => void invalidateBlockState(cache, uid),
    },
  );
}
