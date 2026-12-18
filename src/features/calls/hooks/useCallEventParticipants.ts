import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { fetchCallParticipants } from "../lib/callParticipantsQuery";
import type { CallParticipant } from "../types";

const EMPTY_PARTICIPANTS = new Map<string, CallParticipant[]>();

async function fetchVisibleProfiles(ids: string[]): Promise<Map<string, CallParticipant>> {
  const profiles = new Map<string, CallParticipant>();
  if (ids.length === 0) return profiles;
  const { data, error } = await supabase
    .rpc("read_profiles_visible", { p_ids: ids })
    .select("id, username, display_name, avatar_url, last_seen_at");
  if (error) return profiles;
  for (const profile of (data ?? []) as CallParticipant[]) profiles.set(profile.id, profile);
  return profiles;
}

/** Resolves the real attendees of every typed call event in one batch. A
 * failed lookup yields an empty map so call cards hide the avatar strip
 * instead of inventing participants. */
export function useCallEventParticipants(
  callIds: string[],
  enabled: boolean,
): Map<string, CallParticipant[]> {
  const key = useMemo(
    () => [...new Set(callIds.filter(Boolean))].sort().join(","),
    [callIds],
  );

  const query = useQuery({
    queryKey: ["call-event-participants", key],
    enabled: enabled && key.length > 0,
    staleTime: Infinity,
    queryFn: async (): Promise<Map<string, CallParticipant[]>> => {
      const attendees = await fetchCallParticipants(key.split(","));
      const userIds = [...new Set([...attendees.values()].flat())];
      const profiles = await fetchVisibleProfiles(userIds);
      const resolved = new Map<string, CallParticipant[]>();
      for (const [callId, ids] of attendees) {
        resolved.set(
          callId,
          ids.map((id) => profiles.get(id) ?? { id }),
        );
      }
      return resolved;
    },
  });

  return query.data ?? EMPTY_PARTICIPANTS;
}
