import { Bell, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { TopBanner } from "@/components/ui/top-banner";
import { useCallStore } from "@/features/calls/stores/callStore";
import { usePreferences } from "@/features/settings/preferences-provider";
import { useAuth } from "@/lib/auth-provider";
import { NOTIF_PROMPT_DISMISSED_KEY, shouldShowNotificationPrompt } from "@/lib/push";
import { useIsIOS } from "@/pwa/useIsIOS";
import { usePushControls } from "@/pwa/usePushSubscription";

function readDismissed(): boolean {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(NOTIF_PROMPT_DISMISSED_KEY) === "true"
    );
  } catch {
    return false;
  }
}

function persistDismissed() {
  try {
    localStorage.setItem(NOTIF_PROMPT_DISMISSED_KEY, "true");
  } catch {
    /* Optional storage. */
  }
}

export function NotificationPermissionPrompt() {
  const { user, mfaRequired } = useAuth();
  const { settings } = usePreferences();
  const { isIOS, isStandalone } = useIsIOS();
  const inCall = useCallStore((s) => s.phase !== "idle");
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [busy, setBusy] = useState(false);
  const activeUserId = user && !mfaRequired ? user.id : null;
  const push = usePushControls(activeUserId, settings ? settings.notifications_enabled : null);

  const visible =
    !inCall &&
    shouldShowNotificationPrompt({
      userId: activeUserId,
      mfaRequired,
      supported: push.supported,
      vapidConfigured: push.configured,
      permission: push.permission,
      dismissed,
      isIOS,
      isStandalone,
    });

  if (!visible) return null;

  const dismiss = () => {
    setDismissed(true);
    persistDismissed();
  };

  const enable = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await push.requestAndSubscribe();
    } finally {
      setBusy(false);
      dismiss();
    }
  };

  return (
    <aside aria-label={t("Notifications")}>
      <TopBanner
        tone="accent"
        placement="inline"
        busy={busy}
        icon={<Bell size={18} aria-hidden="true" />}
        className="app-banner app-banner-notifications"
        action={
          <div className="app-banner-actions" aria-busy={busy}>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              className="app-banner-action no-underline transition-[color,background-color,transform,filter,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)] active:translate-y-px active:scale-[0.97] active:brightness-95 active:shadow-none disabled:cursor-progress disabled:opacity-100"
              onClick={() => void enable()}
            >
              {busy && <LoaderCircle size={14} className="app-banner-spinner" aria-hidden="true" />}
              {busy ? t("Enabling…") : t("Enable")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              className="app-banner-action app-banner-action-quiet no-underline transition-[color,background-color,transform,filter,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)] active:translate-y-px active:scale-[0.97] active:brightness-95 active:shadow-none"
              onClick={dismiss}
            >
              {t("Not now")}
            </Button>
          </div>
        }
      >
        {t("Enable notifications for messages and calls.")}
      </TopBanner>
      <span
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-pwa-live="notifications"
      >
        {busy ? t("Enabling…") : ""}
      </span>
    </aside>
  );
}
