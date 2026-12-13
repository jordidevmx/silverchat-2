/**
 * Query keys that must refetch when the chats list receives a Realtime event.
 * Profile keys are only needed when a membership row was inserted or deleted;
 * an UPDATE (read marker, pin, mute) must not re-sign every avatar.
 */
export function chatsRealtimeInvalidations(userId: string, includeProfiles: boolean): unknown[][] {
  const keys: unknown[][] = [
    ["chats", userId],
    ["community-chats", userId],
    ["message-requests", userId],
    ["chat-detail", userId],
    ["chat-members", userId],
    ["group-members", userId],
  ];
  if (includeProfiles) {
    keys.push(
      ["direct-contacts"],
      ["contacts"],
      ["user-search"],
      ["contact-profile"],
      ["avatar-url"],
    );
  }
  return keys;
}
