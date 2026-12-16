export type GroupInvitePreview = {
  name: string;
  description: string | null;
  hasAvatar: boolean;
};

export type JoinGroupInviteOutcome =
  | { type: "joined"; chatId: string }
  | { type: "pending_approval" }
  | { type: "processed" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function parseGroupInvitePreview(value: unknown): GroupInvitePreview | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      throw new Error("Invalid group invite preview");
    }
  }
  if (parsed === null || parsed === undefined) return null;

  const record = asRecord(parsed);
  if (!record) throw new Error("Invalid group invite preview");

  if (typeof record.name !== "string" || !record.name.trim()) {
    throw new Error("Invalid group invite preview");
  }
  if (typeof record.has_avatar !== "boolean") {
    throw new Error("Invalid group invite preview");
  }

  let description: string | null = null;
  if (record.description !== null && record.description !== undefined) {
    if (typeof record.description !== "string") {
      throw new Error("Invalid group invite preview");
    }
    description = record.description.trim() ? record.description : null;
  }

  return { name: record.name.trim(), description, hasAvatar: record.has_avatar };
}

export function parseJoinGroupInviteResult(result: unknown): JoinGroupInviteOutcome {
  let parsed = result;
  if (typeof result === "string") {
    try {
      parsed = JSON.parse(result);
    } catch {
      return UUID_RE.test(result) ? { type: "joined", chatId: result } : { type: "processed" };
    }
  }

  const record = asRecord(parsed);
  if (record?.status === "pending_approval") return { type: "pending_approval" };
  if (typeof record?.chat_id === "string" && UUID_RE.test(record.chat_id)) {
    return { type: "joined", chatId: record.chat_id };
  }
  return { type: "processed" };
}
