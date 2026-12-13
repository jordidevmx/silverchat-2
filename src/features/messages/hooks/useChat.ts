import { useQuery } from "@tanstack/react-query";
import { allRows, chunks } from "@/features/chats/hooks/useChats";
import { useAuth } from "@/lib/auth-provider";
import {
  attachPostgrestStatus,
  cacheChatDetails,
  readCachedChatDetails,
  withOfflineFallback,
} from "@/lib/message-cache";
import { supabase } from "@/lib/supabase";
import { CHAT_QUERY_OPTIONS } from "../lib/chatQueryPolicy";
import { type ChatDetails, detailKey } from "../types";
export function useChat(chatId: string) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  return useQuery({
    queryKey: detailKey(userId, chatId),
    enabled: !!user && !!chatId,
    ...CHAT_QUERY_OPTIONS,
    queryFn: async (): Promise<ChatDetails | null> =>
      withOfflineFallback({
        fetchOnline: async (): Promise<ChatDetails | null> => {
          const [chat, members, requests] = await Promise.all([
            supabase.from("chats").select("*").eq("id", chatId).maybeSingle(),
            allRows((from, to) =>
              supabase
                .from("chat_members")
                .select("*")
                .eq("chat_id", chatId)
                .order("user_id")
                .range(from, to),
            ),
            supabase
              .from("chat_requests")
              .select("*")
              .eq("chat_id", chatId)
              .eq("status", "pending")
              .limit(1)
              .maybeSingle(),
          ]);
          if (chat.error) throw attachPostgrestStatus(chat.error, chat.status);
          if (requests.error) throw attachPostgrestStatus(requests.error, requests.status);
          const own = members.find((m) => m.user_id === (user?.id ?? ""));
          const request = requests.data ?? undefined;
          const pendingRecipient = request?.recipient_id === (user?.id ?? "");
          if ((!chat.data || !own) && !pendingRecipient) return null;
          if (chat.data?.status === "rejected") return null;
          const ids = [
            ...new Set([
              ...members.map((m) => m.user_id),
              ...(request ? [request.sender_id, request.recipient_id] : []),
            ]),
          ];
          const profiles = (
            await Promise.all(
              chunks(ids).map((part) =>
                allRows((from, to) =>
                  supabase
                    .rpc("read_profiles_visible", { p_ids: part })
                    .select("*")
                    .in("id", part)
                    .order("id")
                    .range(from, to),
                ),
              ),
            )
          ).flat();
          const other = profiles.find((p) => p.id !== (user?.id ?? ""));
          const otherUserId =
            chat.data?.type === "direct"
              ? (chat.data.direct_pair_key?.split("::").find((id) => id !== user?.id) ??
                other?.id ??
                undefined)
              : request
                ? pendingRecipient
                  ? request.sender_id
                  : request.recipient_id
                : (other?.id ?? undefined);
          let isBlocked = false;
          let isBlockedByOther = false;
          if (chat.data?.type === "direct" && user?.id && otherUserId) {
            const [blockRes, inverseRes] = await Promise.all([
              supabase
                .from("user_blocks")
                .select("blocked_id")
                .eq("blocker_id", user.id)
                .eq("blocked_id", otherUserId)
                .maybeSingle(),
              supabase
                .from("user_blocks")
                .select("blocker_id")
                .eq("blocker_id", otherUserId)
                .eq("blocked_id", user.id)
                .maybeSingle(),
            ]);
            if (!blockRes.error) {
              isBlocked = Boolean(blockRes.data);
            }
            if (!inverseRes.error) {
              isBlockedByOther = Boolean(inverseRes.data);
            }
          }
          let communityName: string | undefined;
          let communityOwnerId: string | null = null;
          let communityRole: ChatDetails["communityRole"];
          let communitySilencedUntil: string | null = null;
          let isAnnouncementWriter = false;
          let communityAuthorRoles:
            | Record<string, NonNullable<ChatDetails["communityRole"]>>
            | undefined;
          const systemRole =
            chat.data?.system_role === "announcements" ? ("announcements" as const) : null;
          const writePolicy =
            chat.data?.write_policy === "owner_only" ||
            chat.data?.write_policy === "admins" ||
            chat.data?.write_policy === "moderators"
              ? chat.data.write_policy
              : "all";

          if (chat.data?.community_id) {
            const communityId = chat.data.community_id;
            const [c, cm, writers] = await Promise.all([
              supabase
                .from("communities")
                .select("name, owner_id")
                .eq("id", communityId)
                .maybeSingle(),
              allRows((from, to) =>
                supabase
                  .from("community_members")
                  .select("user_id, role, silenced_until")
                  .eq("community_id", communityId)
                  .order("user_id")
                  .range(from, to),
              ),
              systemRole === "announcements" && user?.id
                ? supabase
                    .from("community_announcement_writers")
                    .select("user_id")
                    .eq("community_id", communityId)
                    .eq("user_id", user.id)
                    .maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            ]);
            if (c.error) throw c.error;
            communityName = c.data?.name;
            communityOwnerId = c.data?.owner_id ?? null;
            isAnnouncementWriter = Boolean(writers.data);
            communityAuthorRoles = {};
            for (const row of cm) {
              const effRole =
                row.user_id === communityOwnerId
                  ? "owner"
                  : row.role === "admin"
                    ? "admin"
                    : row.role === "moderator"
                      ? "moderator"
                      : "member";
              communityAuthorRoles[row.user_id] = effRole;
              if (row.user_id === user?.id) {
                communityRole = effRole;
                communitySilencedUntil = row.silenced_until ?? null;
              }
            }
          }
          return {
            id: chatId,
            status: chat.data?.status ?? "pending_request",
            createdBy: chat.data?.created_by ?? null,
            ownerId: chat.data?.owner_id ?? null,
            createdAt: chat.data?.created_at ?? "",
            description: chat.data?.description ?? null,
            otherUserId,
            type: chat.data?.type ?? "direct",
            name: chat.data?.name ?? other?.display_name ?? "SilverChat",
            avatar:
              chat.data?.type === "group" || chat.data?.type === "community_chat"
                ? chat.data.avatar_url
                : (chat.data?.avatar_url ?? other?.avatar_url ?? null),
            members: members.map((m) => ({
              ...m,
              profile: profiles.find((p) => p.id === m.user_id),
            })),
            own,
            other,
            communityId: chat.data?.community_id ?? null,
            communityName,
            communityOwnerId,
            communityRole,
            communitySilencedUntil,
            communityAuthorRoles,
            systemRole,
            writePolicy,
            isAnnouncementWriter,
            request,
            onlyAdminsCanAddMembers: !!chat.data?.only_admins_can_add_members,
            onlyAdminsCanShareLink: !!chat.data?.only_admins_can_share_link,
            onlyAdminsCanSend: !!chat.data?.only_admins_can_send,
            onlyAdminsCanEditInfo: !!chat.data?.only_admins_can_edit_info,
            requireAdminApproval: !!chat.data?.require_admin_approval,
            isBlocked,
            isBlockedByOther,
            readOnly: pendingRecipient,
          };
        },
        writeCache: async (details) => {
          if (details) await cacheChatDetails(userId, chatId, details);
        },
        readCache: () => readCachedChatDetails(userId, chatId),
      }),
  });
}
