export interface NovedadesRealtimeEvent {
  table: string;
  userId: string;
}

/**
 * Maps a Realtime table event to the query-key prefixes that must refetch.
 * The hook owns the subscription; this mapping is pure so it stays testable.
 */
export function novedadesRealtimeInvalidations({
  table,
  userId,
}: NovedadesRealtimeEvent): unknown[][] {
  if (table === "stories") {
    return [["stories", userId], ["my-stories", userId], ["story-viewers"]];
  }
  if (table === "channel_feed_events" || table === "channel_events") {
    return [
      ["channels", userId],
      ["discover-channels", userId],
      ["channel-info"],
      ["channel-invitations-received", userId],
      ["channel-invitations-sent", userId],
    ];
  }
  return [];
}
