import { Check } from "lucide-react";
import { type CSSProperties, useEffect, useId, useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { SettingsDialog } from "@/components/ui/settings-surfaces";

const DURATION_MS = 3000;

export function SecuritySuccessDialog({
  kind,
  onClose,
}: {
  kind: "enroll" | "disable";
  onClose: () => void;
}) {
  const { t } = useI18n();
  const messageId = useId();
  const [remaining, setRemaining] = useState(100);
  const message =
    kind === "enroll"
      ? t("2FA setup completed successfully")
      : t("Two-factor authentication disabled");

  // The timer and the visible depletion start together when the dialog mounts.
  useEffect(() => {
    const timer = window.setTimeout(onClose, DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const value = Math.max(0, 100 - ((now - start) / DURATION_MS) * 100);
      setRemaining(value);
      if (value > 0) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <SettingsDialog
      className="auth-modal security-success-dialog"
      title={message}
      labelledBy={messageId}
      onClose={onClose}
    >
      {(close) => (
        <div className="security-success-body" role="status" aria-live="polite">
          <div className="security-success-ring-wrap">
            <progress
              className="security-success-ring"
              value={remaining}
              max={100}
              style={{ "--security-ring-value": String(remaining) } as CSSProperties}
              aria-label={t("Confirmation closes automatically")}
            />
            <span className="security-success-check" aria-hidden="true">
              <Check size={34} strokeWidth={2.5} />
            </span>
          </div>
          <p id={messageId}>{message}</p>
          <div className="security-dialog-actions">
            <Button type="button" onClick={close}>
              {t("Done")}
            </Button>
          </div>
        </div>
      )}
    </SettingsDialog>
  );
}
