import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { cn } from "@/lib/utils";
import { InfrastructureNotice } from "./auth-surfaces";

export type TopBannerTone = "danger" | "warning" | "info" | "accent";
export type TopBannerPlacement = "fixed" | "inline";

export interface TopBannerProps {
  children: ReactNode;
  tone?: TopBannerTone;
  placement?: TopBannerPlacement;
  busy?: boolean;
  role?: "status" | "alert";
  icon?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

/**
 * Reusable top banner for infrastructure, security and authenticated app
 * notices. The default fixed placement overlays the viewport edge; inline
 * placement joins the authenticated shell without covering page headers.
 */
export function TopBanner({
  children,
  tone = "info",
  placement = "fixed",
  busy = false,
  role,
  icon,
  action,
  onDismiss,
  dismissLabel,
  className,
}: TopBannerProps) {
  const { t } = useI18n();
  const resolvedRole = role ?? (tone === "danger" ? "alert" : "status");
  const resolvedDismissLabel = dismissLabel ?? t("Dismiss");
  return (
    <div
      className={cn("top-banner", `top-banner-${tone}`, className)}
      data-tone={tone}
      data-placement={placement}
      aria-busy={busy || undefined}
    >
      <div className="top-banner-inner">
        <InfrastructureNotice role={resolvedRole} icon={icon}>
          <div className="top-banner-content">
            <span>{children}</span>
            {action && <span className="top-banner-action">{action}</span>}
          </div>
        </InfrastructureNotice>
        {onDismiss && (
          <button
            type="button"
            className="top-banner-dismiss"
            aria-label={resolvedDismissLabel}
            onClick={onDismiss}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
