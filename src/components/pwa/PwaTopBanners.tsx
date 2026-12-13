import { useRouterState } from "@tanstack/react-router";
import { NotificationPermissionPrompt } from "@/components/pwa/NotificationPermissionPrompt";
import { UpdateAvailableBanner } from "@/components/pwa/UpdateAvailableBanner";
import { useAuth } from "@/lib/auth-provider";
import { shouldHidePwaBanner } from "@/lib/banner-visibility";
import { useSupabaseHealth } from "@/lib/supabase-health";
import { useTopBannerSlot } from "@/lib/top-banner-slot";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";

/**
 * Authenticated PWA notices. Mounted inside ChatLayout so the UI only exists
 * after login and never on onboarding, while the service worker itself is
 * registered globally by ServiceWorkerUpdateProvider.
 */
export function PwaTopBanners() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const online = useOnlineStatus();
  const down = useSupabaseHealth((s) => s.down);
  const securityActive = useTopBannerSlot((s) => s.securityActive);
  const { user, mfaRequired } = useAuth();

  if (!user || mfaRequired || !online || down || securityActive || shouldHidePwaBanner(pathname))
    return null;

  return (
    <div className="pwa-banner-stack">
      <UpdateAvailableBanner />
      <NotificationPermissionPrompt />
    </div>
  );
}
