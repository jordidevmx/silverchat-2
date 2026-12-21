// Ever-joined counts and real attendees for group calls. `call_participants`
// postdates the generated database types until `pnpm db:types` runs on this
// branch, so the query builder is typed once here instead of spreading casts
// through hooks.
import { supabase } from "@/lib/supabase";

interface ParticipantRow {
  call_id: string;
  user_id: string;
}

interface AttendeeRow extends ParticipantRow {
  joined_at: string;
}

type ParticipantResult = PromiseLike<{
  data: ParticipantRow[] | null;
  error: { message: string } | null;
}>;

interface ParticipantQuery extends ParticipantResult {
  order: (column: string, options?: { ascending?: boolean }) => ParticipantQuery;
}

type AttendeeResult = PromiseLike<{
  data: AttendeeRow[] | null;
  error: { message: string } | null;
}>;

interface AttendeeQuery extends AttendeeResult {
  order: (column: string, options?: { ascending?: boolean }) => AttendeeQuery;
}

type ParticipantClient = {
  from: (relation: string) => {
    select: (columns: string) => {
      in: (
        column: string,
        values: string[],
      ) => {
        in: (column: string, values: string[]) => ParticipantQuery & AttendeeQuery;
      };
    };
  };
};

/** Distinct people who ever joined each call (joined + left rows). */
export async function fetchEverJoinedCounts(callIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (callIds.length === 0) return counts;

  const client = supabase as unknown as ParticipantClient;
  const { data } = await client
    .from("call_participants")
    .select("call_id, user_id")
    .in("call_id", callIds)
    .in("state", ["joined", "left"]);

  const seen = new Map<string, Set<string>>();
  for (const row of data ?? []) {
    const users = seen.get(row.call_id) ?? new Set<string>();
    users.add(row.user_id);
    seen.set(row.call_id, users);
  }
  for (const [callId, users] of seen) counts.set(callId, users.size);
  return counts;
}

/** Real attendees per call (joined + left rows), in the order they joined.
 * One batched query covers every call currently visible in the timeline. */
export async function fetchCallParticipants(callIds: string[]): Promise<Map<string, string[]>> {
  const participants = new Map<string, string[]>();
  if (callIds.length === 0) return participants;

  const client = supabase as unknown as ParticipantClient;
  const { data } = await client
    .from("call_participants")
    .select("call_id, user_id, joined_at")
    .in("call_id", callIds)
    .in("state", ["joined", "left"])
    .order("joined_at", { ascending: true });

  const seen = new Map<string, Set<string>>();
  for (const row of data ?? []) {
    let users = seen.get(row.call_id);
    if (!users) {
      users = new Set<string>();
      seen.set(row.call_id, users);
    }
    if (users.has(row.user_id)) continue;
    users.add(row.user_id);
    const list = participants.get(row.call_id) ?? [];
    list.push(row.user_id);
    participants.set(row.call_id, list);
  }
  return participants;
}
