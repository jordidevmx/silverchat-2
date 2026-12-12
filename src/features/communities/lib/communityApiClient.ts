import { supabase } from "@/lib/supabase";
import { communityApi } from "./communityApi";

/**
 * App-bound community actions. UI code imports this module instead of the
 * Supabase client so provider access stays behind a domain wrapper.
 */
export const communityApiClient = communityApi(supabase);
