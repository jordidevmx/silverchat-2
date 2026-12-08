import { useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import {
  detectDeviceLanguage,
  isSupportedLanguage,
  readStoredLanguage,
  resolveEffectiveLanguage,
} from "@/lib/language";
import { usePreferences } from "./preferences-provider";

/**
 * Applies the effective language once preferences are known. Onboarding keeps
 * the device language until the user finishes and the choice becomes explicit.
 */
export function AccountLanguageSync() {
  const { settings } = usePreferences();
  const { applyLanguage } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onboarding = pathname === "/onboarding" || pathname.startsWith("/onboarding/");
  const accountLanguage = settings?.language;
  const languageExplicit = settings?.language_explicit;

  useEffect(() => {
    if (onboarding || !accountLanguage) return;
    const deviceLanguage = readStoredLanguage() ?? detectDeviceLanguage();
    applyLanguage(
      resolveEffectiveLanguage({
        accountLanguage: isSupportedLanguage(accountLanguage) ? accountLanguage : null,
        languageExplicit,
        deviceLanguage,
      }),
    );
  }, [onboarding, accountLanguage, languageExplicit, applyLanguage]);

  return null;
}
