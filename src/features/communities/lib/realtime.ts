export interface CommunityRealtimeEvent {
  eventType?: string;
  table?: string;
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
}

const HEAVY_KEYS = [
  "communities",
  "community",
  "community-chats",
  "community-members",
  "chats",
  "chat-detail",
];

/**
 * Member-count churn (every join/leave updates `communities.member_count`) must
 * not refetch chats and chat details for every connected user. Metadata edits
 * and membership row changes still refresh the full surface.
 */
export function communityRealtimeInvalidations(
  event: CommunityRealtimeEvent,
  userId: string,
): unknown[][] {
  const key = (name: string) => [name, userId];
  if (event.table === "communities" && event.eventType === "UPDATE" && event.new && event.old) {
    const metadataChanged = Object.keys(event.new).some(
      (field) =>
        field !== "member_count" &&
        field !== "updated_at" &&
        event.new?.[field] !== event.old?.[field],
    );
    if (!metadataChanged) return [key("communities"), key("community")];
  }
  return HEAVY_KEYS.map(key);
}
