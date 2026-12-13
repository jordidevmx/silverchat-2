import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-provider";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { novedadesRealtimeInvalidations } from "../lib/realtime";

/** Live stories, channel list, channel info and invitation caches. */
export function useNovedadesRealtime(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();

  const refreshTable = (table: string) => {
    for (const queryKey of novedadesRealtimeInvalidations({ table, userId: uid })) {
      void cache.invalidateQueries({ queryKey });
    }
  };

  useRealtimeChannel(
    `novedades:${uid}`,
    [
      {
        filter: { event: "*", schema: "public", table: "stories" },
        handler: () => refreshTable("stories"),
      },
      {
        filter: { event: "INSERT", schema: "public", table: "channel_feed_events" },
        handler: () => refreshTable("channel_feed_events"),
      },
      {
        filter: { event: "INSERT", schema: "public", table: "channel_events" },
        handler: () => refreshTable("channel_events"),
      },
    ],
    {
      enabled: Boolean(uid),
      onRefresh: () => {
        refreshTable("stories");
        refreshTable("channel_feed_events");
        refreshTable("channel_events");
      },
    },
  );
}
