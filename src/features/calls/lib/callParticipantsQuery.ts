// Ever-joined counts for group calls. `call_participants` postdates the
// generated database types until `pnpm db:types` runs on this branch, so the
// query builder is typed once here instead of spreading casts through hooks.
import { supabase } from "@/lib/supabase";

interface ParticipantRow {
  call_id: string;
  user_id: string;
}

type ParticipantClient = {
  from: (relation: string) => {
    select: (columns: string) => {
      in: (
        column: string,
        values: string[],
      ) => {
        in: (
          column: string,
          values: string[],
        ) => PromiseLike<{ data: ParticipantRow[] | null; error: { message: string } | null }>;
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
