import { Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { IOSInstallInstructions } from "@/components/pwa/IOSInstallInstructions";
import { AppSkeleton } from "@/features/auth/components";
import { nextDestination, safeRedirect } from "@/features/auth/navigation";
import type { AuthState } from "@/features/auth/types";
import { ActiveCallBanner } from "@/features/calls/components/ActiveCallBanner";
import { CallProvider } from "@/features/calls/components/CallProvider";
import { ChatDetailsPanel } from "@/features/chats/components/ChatDetailsPanel";
import { ChatLayout } from "@/features/chats/components/ChatLayout";
import { ChatList } from "@/features/chats/components/ChatList";
import { CommunityChatSidebar } from "@/features/communities/components/CommunityChatSidebar";
import { useCommunitiesRealtime } from "@/features/communities/hooks/useCommunitiesRealtime";
import { useCommunity } from "@/features/communities/hooks/useCommunity";
import { useNovedadesRealtime } from "@/features/novedades/hooks/useNovedadesRealtime";
import { AccountLanguageSync } from "@/features/settings/account-language-sync";
import { PendingDeletionBanner } from "@/features/settings/components/PendingDeletionBanner";
import { QueryState } from "@/features/settings/components/shared";
import { useBlocksRealtime } from "@/features/settings/hooks/useBlocksRealtime";
import { useSessionSecurityRealtime } from "@/features/settings/hooks/useSessionSecurityRealtime";
import { useUserEvents } from "@/features/settings/hooks/useUserEvents";
import { usePreferences } from "@/features/settings/preferences-provider";
import { useAuth } from "@/lib/auth-provider";
import { usePushSubscriptionSync } from "@/pwa/usePushSubscription";
export function requireAuthentication(auth: AuthState, href: string, pathname: string) {
  if (auth.sessionExpired || auth.sessionRevoked) return;
  if (!auth.user)
    throw redirect({
      href: `/auth/login?${new URLSearchParams({ redirect: safeRedirect(href) })}`,
    });
  if (auth.mfaRequired)
    throw redirect({
      href: `/auth/2fa-verify?${new URLSearchParams({ redirect: safeRedirect(href) })}`,
    });
  if (
    /^user_[a-f0-9]{8}$/.test(auth.profile?.username ?? "") &&
    pathname !== "/onboarding/pick-username"
  )
    throw redirect({ href: nextDestination(auth.profile?.username, href) });
}
export function AuthenticatedLayout() {
  const auth = useAuth();
  const { settings } = usePreferences();
  const section = useRouterState({
    select: (state) => state.location.pathname.split("/")[1]?.toLowerCase(),
  });
  const activeUserId = auth.user && !auth.mfaRequired ? auth.user.id : null;
  usePushSubscriptionSync(activeUserId, settings ? settings.notifications_enabled : null);
  useNovedadesRealtime(activeUserId);
  useBlocksRealtime(activeUserId);
  useSessionSecurityRealtime(activeUserId);
  useUserEvents(activeUserId);
  useCommunitiesRealtime(activeUserId);
  if (!auth.user || auth.mfaRequired) return <AppSkeleton />;
  const content =
    section === "onboarding" ? (
      <>
        <IOSInstallInstructions />
        <ActiveCallBanner />
        <PendingDeletionBanner />
        <Outlet />
      </>
    ) : (
      <>
        <IOSInstallInstructions />
        <SectionLayout />
      </>
    );
  // Incoming-call realtime, lifecycle and modals stay live in every
  // authenticated section (Prompt #12 section 14).
  return (
    <CallProvider>
      <AccountLanguageSync />
      {content}
    </CallProvider>
  );
}

function SectionLayout() {
  const params = useRouterState({ select: (state) => state.matches.at(-1)?.params });
  const communityId = params && "communityId" in params ? params.communityId : undefined;
  const chatId = params && "chatId" in params ? params.chatId : undefined;
  const path = useRouterState({ select: (state) => state.location.pathname.replace(/\/$/, "") });
  const community = useCommunity(communityId ?? "");
  if (communityId && !community.data)
    return (
      <ChatLayout>
        <main id="main" className="p-6">
          <QueryState
            loading={community.isPending}
            error={community.error}
            retry={() => void community.refetch()}
          />
        </main>
      </ChatLayout>
    );
  if (!communityId && path !== "/chats" && !chatId)
    return (
      <ChatLayout>
        <Outlet />
      </ChatLayout>
    );
  const conversationPath = communityId
    ? `/communities/${communityId}/chats/${chatId}`
    : `/chats/${chatId}`;
  const listOnly = path === "/chats" || path === `/communities/${communityId}`;
  return (
    <ChatLayout
      listOnly={listOnly}
      list={
        community.data && communityId ? (
          <CommunityChatSidebar
            key={communityId}
            community={community.data}
            activeChatId={chatId}
          />
        ) : (
          <ChatList activeChatId={chatId} />
        )
      }
      details={
        chatId &&
        path === conversationPath && <ChatDetailsPanel chatId={chatId} communityId={communityId} />
      }
    >
      <Outlet />
    </ChatLayout>
  );
}
