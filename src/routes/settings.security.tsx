import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { useI18n } from "@/app/providers/i18n-provider";
import { BackupCodesSurface } from "@/components/ui/backup-codes-surface";
import { Button } from "@/components/ui/button";
import { SettingsDialog } from "@/components/ui/settings-surfaces";
import { CodeInput, InlineError } from "@/features/auth/components";
import { SettingsPage } from "@/features/settings/components/presentation";
import { SecuritySummaryCard } from "@/features/settings/components/SecuritySummaryCard";
import { useSecuritySettings } from "@/features/settings/hooks/useSecuritySettings";

export function SecurityPage() {
  const { t } = useI18n();
  const {
    verifiedFactor,
    enrollment,
    action,
    setAction,
    codes,
    setCodes,
    saved,
    setSaved,
    busy,
    error,
    notice,
    setNotice,
    control,
    reset,
    errors,
    isSubmitting,
    begin,
    submit,
    download,
    copy,
    disableSucceeded,
  } = useSecuritySettings();
  const [showDisabled, setShowDisabled] = useState(false);

  useEffect(() => {
    if (!disableSucceeded) return;
    setShowDisabled(true);
    const timer = window.setTimeout(() => setShowDisabled(false), 3000);
    return () => window.clearTimeout(timer);
  }, [disableSucceeded]);

  return (
    <SettingsPage title="Security" description="Keep your account in your hands.">
      <SecuritySummaryCard />
      <div className="settings-card settings-card-body security-card">
        <div className="security-heading">
          <ShieldCheck size={28} strokeWidth={1.75} aria-hidden="true" />
          <h2>{t("Two-factor authentication")}</h2>
        </div>
        {verifiedFactor ? (
          <>
            <p className="status-badge">{t("Enabled")}</p>
            <p>{verifiedFactor.friendly_name || t("Authenticator app")}</p>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                reset();
                setAction("replace_backups");
              }}
            >
              {t("Regenerate backup codes")}
            </Button>
            <Button
              variant="destructive"
              type="button"
              onClick={() => {
                reset();
                setAction("disable");
              }}
            >
              {t("Disable 2FA")}
            </Button>
          </>
        ) : (
          <>
            <p>{t("Add a code from your authenticator app when signing in.")}</p>
            <Button type="button" onClick={begin} disabled={busy}>
              {busy ? t("Starting setup…") : t("Enable 2FA")}
            </Button>
          </>
        )}
        <InlineError>{t(error)}</InlineError>
        <p role="status">{t(notice)}</p>
      </div>

      {action && (
        <SettingsDialog
          className="auth-modal"
          title={
            action === "enroll"
              ? t("Set up your authenticator")
              : action === "disable"
                ? t("Disable two-factor authentication?")
                : t("Regenerate backup codes?")
          }
          onClose={() => setAction(null)}
          canClose={!isSubmitting}
        >
          {(close) => (
            <div className="security-dialog-body">
              {action === "enroll" && enrollment ? (
                <div className="security-dialog-section">
                  <p>
                    {t(
                      "Scan this code with your authenticator app, then enter the six-digit code.",
                    )}
                  </p>
                  <img
                    className="qr-code"
                    src={
                      enrollment.totp.qr_code.startsWith("data:")
                        ? enrollment.totp.qr_code
                        : `data:image/svg+xml;utf8,${encodeURIComponent(enrollment.totp.qr_code)}`
                    }
                    alt={t("Authenticator enrollment QR code")}
                  />
                  <p>{t("Or enter this setup key:")}</p>
                  <code className="setup-key">{enrollment.totp.secret}</code>
                </div>
              ) : (
                <div className="security-dialog-section">
                  <p>
                    {action === "disable"
                      ? t(
                          "This will remove 2FA from your account. Anyone with access to your email will be able to sign in.",
                        )
                      : t("This will invalidate all existing backup codes.")}
                  </p>
                </div>
              )}
              <form className="security-dialog-form" onSubmit={submit} noValidate>
                <Controller
                  control={control}
                  name="code"
                  render={({ field }) => (
                    <CodeInput
                      value={field.value}
                      onChange={field.onChange}
                      invalid={!!errors.code}
                    />
                  )}
                />
                <InlineError>{t(errors.code?.message || errors.root?.message || "")}</InlineError>
                <div className="security-dialog-actions">
                  <Button variant="outline" type="button" disabled={isSubmitting} onClick={close}>
                    {t("Cancel")}
                  </Button>
                  <Button disabled={isSubmitting} type="submit">
                    {isSubmitting ? t("Verifying…") : t("Verify and continue")}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </SettingsDialog>
      )}

      {codes.length > 0 && (
        <SettingsDialog
          className="auth-modal"
          title={t("Save your backup codes")}
          onClose={() => {}}
          canClose={false}
        >
          {() => (
            <div className="security-dialog-body">
              <div className="security-dialog-section">
                <p className="settings-security-lock" role="note">
                  {t(
                    "Navigation stays locked until you confirm these codes are saved and select Done.",
                  )}
                </p>
                <p>
                  {t(
                    "Save these codes somewhere safe. You won’t see them again. Each code can be used once.",
                  )}
                </p>
              </div>
              <BackupCodesSurface codes={codes} onDownload={download} onCopy={copy} />
              <p role="status">{t(notice)}</p>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={saved}
                  onChange={(event) => setSaved(event.target.checked)}
                />
                {t("I’ve saved these codes")}
              </label>
              <div className="security-dialog-actions">
                <Button
                  type="button"
                  disabled={!saved}
                  onClick={() => {
                    setCodes([]);
                    setNotice(t("Your account is protected with 2FA."));
                  }}
                >
                  {t("Done")}
                </Button>
              </div>
            </div>
          )}
        </SettingsDialog>
      )}

      {showDisabled && (
        <SettingsDialog
          className="auth-modal"
          title={t("Two-factor authentication disabled")}
          onClose={() => setShowDisabled(false)}
        >
          {(close) => (
            <div className="security-dialog-body" role="status" aria-live="polite">
              <p>{t("Two-factor authentication is disabled.")}</p>
              <div className="security-dialog-actions">
                <Button type="button" onClick={close}>
                  {t("Done")}
                </Button>
              </div>
            </div>
          )}
        </SettingsDialog>
      )}
    </SettingsPage>
  );
}
