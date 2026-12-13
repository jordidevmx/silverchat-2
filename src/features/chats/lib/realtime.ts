/**
 * Query keys that must refetch when the chats list receives a Realtime event.
 * Profile keys are only needed when a membership row was inserted or deleted;
 * an UPDATE (read marker, pin, mute) must not re-sign every avatar. Detail and
 * member keys are equally membership-only: a message or receipt must not
 * refetch the heavy chat-detail query for every conversation.
 */
export function chatsRealtimeInvalidations(
  userId: string,
  includeProfiles: boolean,
  includeMembership = false,
): unknown[][] {
  const keys: unknown[][] = [
    ["chats", userId],
    ["community-chats", userId],
    ["message-requests", userId],
  ];
  if (includeMembership) {
    keys.push(["chat-detail", userId]);
  }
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
