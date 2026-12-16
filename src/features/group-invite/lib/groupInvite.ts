import { supabase } from "@/lib/supabase";
import {
  type GroupInvitePreview,
  type JoinGroupInviteOutcome,
  parseGroupInvitePreview,
  parseJoinGroupInviteResult,
} from "./parsers";

export type { GroupInvitePreview, JoinGroupInviteOutcome } from "./parsers";

export async function fetchGroupInvitePreview(token: string): Promise<GroupInvitePreview | null> {
  const { data, error } = await supabase.rpc("get_group_invite_preview", { p_token: token });
  if (error) throw error;
  return parseGroupInvitePreview(data);
}

export async function fetchGroupInviteAvatarUrl(token: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ signedUrl?: string }>(
    "sign-channel-media",
    { body: { kind: "group_invite_avatar", token } },
  );
  if (error) throw error;
  if (!data?.signedUrl) throw new Error("Group invite avatar unavailable");
  return data.signedUrl;
}

export async function joinGroupViaInvite(token: string): Promise<JoinGroupInviteOutcome> {
  const { data, error } = await supabase.rpc("join_group_via_invite", { p_token: token });
  if (error) throw error;
  return parseJoinGroupInviteResult(data);
}
