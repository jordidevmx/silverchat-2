import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { missingProfileIds } from "../lib/participantProfiles";
import { upsertParticipant, useCallStore } from "../stores/callStore";
import type { CallParticipant } from "../types";

async function fetchVisibleProfiles(ids: string[]): Promise<CallParticipant[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .rpc("read_profiles_visible", { p_ids: ids })
    .select("id, username, display_name, avatar_url, last_seen_at");
  if (error) return [];
  return (data ?? []) as CallParticipant[];
}

/** Fills `CallMember.profile` for every identity in the room, so tiles render
 * the avatar and display name instead of "Unavailable contact". */
export function useCallParticipantProfiles() {
  const participants = useCallStore((state) => state.participants);
  const ids = missingProfileIds(participants);
  const key = ids.join(",");

  useEffect(() => {
    if (!key) return;
    let disposed = false;
    void fetchVisibleProfiles(key.split(",")).then((profiles) => {
      if (disposed) return;
      for (const profile of profiles) upsertParticipant(profile.id, { profile });
    });
    return () => {
      disposed = true;
    };
  }, [key]);
}
