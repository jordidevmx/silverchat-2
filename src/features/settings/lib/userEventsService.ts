import { supabase } from "@/lib/supabase";
import type { UserEvent } from "./userEvents";

export interface UserEventRow extends UserEvent {
  id: string;
  created_at: string;
  read_at: string | null;
}

const PAGE_SIZE = 100;
const MAX_CATCH_UP_PAGES = 5;

/** Unread per-user signals, oldest first, so none are skipped on catch-up. */
export async function fetchUnreadUserEvents(limit = PAGE_SIZE): Promise<UserEventRow[]> {
  const { data, error } = await supabase
    .from("user_events")
    .select("*")
    .is("read_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as UserEventRow[];
}

export async function markUserEventRead(id: string): Promise<void> {
  const { error } = await supabase
    .from("user_events")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .is("read_at", null);
  if (error) throw error;
}

export { MAX_CATCH_UP_PAGES, PAGE_SIZE };
