import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-provider";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { refreshCommunities } from "../lib/cache";

/** Community metadata and membership changes for every visible surface. */
export function useCommunitiesRealtime(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();
  const refresh = () => {
    void refreshCommunities(cache, uid);
  };

  useRealtimeChannel(
    `communities:${uid}`,
    [
      {
        filter: { event: "*", schema: "public", table: "communities" },
        handler: refresh,
      },
      {
        filter: { event: "*", schema: "public", table: "community_members" },
        handler: refresh,
      },
    ],
    { enabled: Boolean(uid), onRefresh: refresh },
  );
}
