import { AlertCircle, Check, ChevronRight, ShieldCheck } from "lucide-react";
import { useI18n } from "@/app/providers/i18n-provider";
import type { SecurityIndicator } from "../hooks/securitySummary";
import { useSecuritySummary } from "../hooks/useSecuritySummary";
import { NavLink, QueryState } from "./shared";

function IndicatorGlyph({ status }: { status: SecurityIndicator["status"] }) {
  if (status === "ok")
    return <Check className="security-summary-ok" size={18} aria-hidden="true" />;
  if (status === "warn" || status === "unavailable") {
    return <AlertCircle className="security-summary-warn" size={18} aria-hidden="true" />;
  }
  return <span className="security-summary-neutral" aria-hidden="true" />;
}

export function SecuritySummaryCard() {
  const summary = useSecuritySummary();
  const { t } = useI18n();

  const rows =
    summary.data && !summary.error
      ? ([
          {
            key: "two-factor",
            label: "Two-factor authentication",
            indicator: summary.data.twoFactor,
          },
          { key: "backup", label: "Backup codes", indicator: summary.data.backupCodes },
          { key: "email", label: "Email", indicator: summary.data.email },
          {
            key: "devices",
            label: "Active devices",
            indicator: summary.data.activeDevices,
            href: "/settings/devices",
          },
        ] as const)
      : [];

  return (
    <div className="settings-card settings-card-body security-summary">
      <div className="security-heading">
        <ShieldCheck size={28} strokeWidth={1.75} aria-hidden="true" />
        <h2>{t("Security summary")}</h2>
      </div>
      <QueryState
        loading={summary.isLoading}
        error={summary.error}
        retry={() => void summary.refetch()}
      />
      {summary.data && !summary.error && (
        <ul className="security-summary-list">
          {rows.map((row) => (
            <li className="security-summary-row" key={row.key}>
              <IndicatorGlyph status={row.indicator.status} />
              <span>{t(row.label)}</span>
              <strong>{t(row.indicator.value)}</strong>
              {"href" in row && row.href && (
                <NavLink
                  href={row.href}
                  className="security-summary-link"
                  aria-label={t(row.label)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </NavLink>
              )}
            </li>
          ))}
        </ul>
      )}
      {summary.data && !summary.error && (
        <NavLink href="/settings/account" className="security-summary-manage">
          {t("Change email")}
          <ChevronRight size={16} aria-hidden="true" />
        </NavLink>
      )}
    </div>
  );
}
