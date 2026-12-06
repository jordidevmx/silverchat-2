import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { useTheme } from "@/app/providers/theme-provider";
import { safeRedirect, searchParams } from "@/features/auth/navigation";
import { usePreferences } from "@/features/settings/preferences-provider";
import { useAuth } from "@/lib/auth-provider";
export function useOnboardingWelcome() {
  const auth = useAuth();
  const router = useRouter();
  const theme = useTheme();
  // A new account starts with the language of the device; the account stores it on finish.
  const { language, setLanguage } = useI18n();
  const { save } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const finish = async (skip = false) => {
    setBusy(true);
    setError("");
    try {
      if (!skip) {
        await save({ theme: theme.theme, accent: theme.accent, language });
      }
      await router.navigate({ href: safeRedirect(searchParams().get("redirect")), replace: true });
    } catch {
      setError("We couldn’t save your preferences. Try again or skip for now.");
    } finally {
      setBusy(false);
    }
  };
  return { auth, theme, language, setLanguage, busy, error, finish };
}
