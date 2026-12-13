import { LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { TopBanner } from "@/components/ui/top-banner";
import { useServiceWorkerUpdateStatus } from "@/pwa/ServiceWorkerUpdateProvider";

export function UpdateAvailableBanner() {
  const { needUpdate, isUpdating, reloadToUpdate } = useServiceWorkerUpdateStatus();
  const { t } = useI18n();
  if (!needUpdate) return null;

  return (
    <>
      <TopBanner
        tone="accent"
        placement="inline"
        busy={isUpdating}
        icon={<Sparkles size={18} aria-hidden="true" />}
        className="app-banner app-banner-update"
        action={
          <Button
            type="button"
            size="sm"
            disabled={isUpdating}
            aria-busy={isUpdating || undefined}
            className="app-banner-action no-underline transition-[color,background-color,transform,filter,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)] active:translate-y-px active:scale-[0.97] active:brightness-95 active:shadow-none disabled:cursor-progress disabled:opacity-100"
            onClick={() => void reloadToUpdate()}
          >
            {isUpdating ? (
              <LoaderCircle size={14} className="app-banner-spinner" aria-hidden="true" />
            ) : (
              <RefreshCw size={14} aria-hidden="true" />
            )}
            {isUpdating ? t("Updating…") : t("Update")}
          </Button>
        }
      >
        {t("New version available.")}
      </TopBanner>
      <span
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-pwa-live="update"
      >
        {isUpdating ? t("Updating…") : ""}
      </span>
    </>
  );
}
