import {
  AlertCircle,
  Check,
  ChevronRight,
  Laptop,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useI18n } from "@/app/providers/i18n-provider";
import type { SecurityIndicator } from "../hooks/securitySummary";
import { useSecuritySummary } from "../hooks/useSecuritySummary";
import { NavLink, QueryState } from "./shared";

function StatusIcon({ status }: { status: SecurityIndicator["status"] }) {
  if (status === "ok") return <Check size={17} aria-hidden="true" />;
  if (status === "warn" || status === "unavailable")
    return <AlertCircle size={17} aria-hidden="true" />;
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
            icon: ShieldCheck,
          },
          {
            key: "backup",
            label: "Backup codes",
            indicator: summary.data.backupCodes,
            icon: LockKeyhole,
          },
          {
            key: "email",
            label: "Email",
            indicator: summary.data.email,
            icon: Mail,
            href: "/settings/account",
            linkLabel: "Change email",
          },
          {
            key: "devices",
            label: "Active devices",
            indicator: summary.data.activeDevices,
            icon: Laptop,
            href: "/settings/devices",
            linkLabel: "Manage devices",
          },
        ] as const)
      : [];

  return (
    <section
      className="settings-card settings-card-body security-summary"
      aria-labelledby="security-summary-title"
    >
      <div className="security-heading">
        <ShieldCheck size={28} strokeWidth={1.75} aria-hidden="true" />
        <h2 id="security-summary-title">{t("Security summary")}</h2>
      </div>
      <QueryState
        loading={summary.isLoading}
        error={summary.error}
        retry={() => void summary.refetch()}
      />
      {summary.data && !summary.error && (
        <ul className="security-summary-list">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <li className="security-summary-row" data-status={row.indicator.status} key={row.key}>
                <span className="security-summary-leading">
                  <span className="security-summary-kind" aria-hidden="true">
                    <Icon size={18} strokeWidth={1.8} />
                  </span>
                  <span className="security-summary-status" data-status={row.indicator.status}>
                    <StatusIcon status={row.indicator.status} />
                  </span>
                </span>
                <span className="security-summary-label">{t(row.label)}</span>
                <strong className="security-summary-value">{t(row.indicator.value)}</strong>
                {"href" in row && row.href && (
                  <NavLink
                    href={row.href}
                    className="security-summary-link"
                    aria-label={t(row.linkLabel)}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </NavLink>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
