import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { nextDestination } from "@/features/auth/navigation";
import { useAuth } from "@/lib/auth-provider";

/**
 * Leave the public auth surfaces when a session already exists. This covers a
 * sign-in completed in another tab or window, including the installed PWA
 * picking up a magic link verified in the browser.
 */
export function useRedirectWhenAuthenticated(redirect: string) {
  const auth = useAuth();
  const router = useRouter();
  const username = auth.profile?.username;
  useEffect(() => {
    if (auth.isLoading || !auth.user) return;
    if (auth.mfaRequired) {
      void router.navigate({
        href: `/auth/2fa-verify?${new URLSearchParams({ redirect })}`,
        replace: true,
      });
      return;
    }
    if (!username) return;
    void router.navigate({ href: nextDestination(username, redirect), replace: true });
  }, [auth.isLoading, auth.user, auth.mfaRequired, username, router, redirect]);
}
