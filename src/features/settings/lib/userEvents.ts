export interface UserEvent {
  kind: string;
  payload: Record<string, unknown>;
}

/** Query-key prefixes that a per-user event must refresh. */
export function userEventInvalidations(event: UserEvent, userId: string): unknown[][] {
  if (event.kind === "channel_invitation") {
    return [
      ["channel-invitations-received", userId],
      ["channels", userId],
      ["discover-channels", userId],
      ["channel-info"],
    ];
  }
  if (event.kind === "community_removed" || event.kind === "community_role_changed") {
    return [
      ["communities", userId],
      ["community", userId],
      ["community-chats", userId],
      ["community-members", userId],
      ["chats", userId],
      ["chat-detail", userId],
    ];
  }
  return [];
}
