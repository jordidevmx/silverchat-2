export type FactorState = "unavailable" | "none" | "unverified" | "verified";
export type Assurance = "aal2" | "insufficient";
export type IndicatorStatus = "ok" | "warn" | "neutral" | "unavailable";

export interface SecurityIndicator {
  readonly status: IndicatorStatus;
  readonly value: string;
}

export interface SecuritySummary {
  readonly twoFactor: SecurityIndicator;
  readonly backupCodes: SecurityIndicator;
  readonly email: SecurityIndicator;
  readonly activeDevices: SecurityIndicator;
  readonly unavailable: boolean;
}

export interface SecuritySummaryInput {
  readonly factorsState: FactorState;
  readonly assurance: Assurance;
  readonly backupCount?: number | null;
  readonly deviceCount?: number | null;
  readonly failed?: boolean;
}

type FactorLike = {
  readonly id?: string;
  readonly factor_type?: string | null;
  readonly status?: string | null;
};

export function factorStateOf(factors: readonly FactorLike[] | undefined): FactorState {
  if (factors === undefined) return "unavailable";
  if (factors.some((factor) => factor.factor_type === "totp" && factor.status === "verified")) {
    return "verified";
  }
  return factors.length === 0 ? "none" : "unverified";
}

export function factorSignatureOf(factors: readonly FactorLike[] | undefined): string {
  if (factors === undefined) return "unavailable";
  const verified = factors
    .filter((factor) => factor.factor_type === "totp" && factor.status === "verified")
    .map((factor) => factor.id ?? "unknown")
    .sort();
  if (verified.length > 0) return `verified:${verified.join(",")}`;
  return `unverified:${factors
    .map((factor) => `${factor.factor_type ?? "?"}:${factor.status ?? "?"}`)
    .sort()
    .join(",")}`;
}

export const securitySummaryKey = (
  userId: string | undefined,
  factorSignature: string,
  assurance: Assurance,
) => ["security-summary", userId, factorSignature, assurance] as const;

const unavailableIndicator = (): SecurityIndicator => ({
  status: "unavailable",
  // Owner-approved display copy (F02). The internal status remains distinct
  // from a verified zero or a missing factor, so no authoritative claim is made.
  value: "Not set up",
});

/**
 * Derives the four informational indicators without trusting counts that RLS may
 * have filtered silently. A verified factor requires AAL2 before a zero count is
 * treated as authoritative; missing factors are never reported as "disabled".
 */
export function deriveSecuritySummary(input: SecuritySummaryInput): SecuritySummary {
  const email: SecurityIndicator = { status: "ok", value: "Verified" };
  if (input.failed || input.factorsState === "unavailable") {
    const unavailable = unavailableIndicator();
    return {
      twoFactor: unavailable,
      backupCodes: unavailable,
      email,
      activeDevices: unavailable,
      unavailable: true,
    };
  }

  const twoFactor: SecurityIndicator =
    input.factorsState === "verified"
      ? { status: "ok", value: "Enabled" }
      : { status: "warn", value: "Not enabled" };

  const countsTrusted = input.factorsState !== "verified" || input.assurance === "aal2";

  const backupCodes: SecurityIndicator = (() => {
    if (!countsTrusted) return unavailableIndicator();
    if (input.factorsState !== "verified") return { status: "warn", value: "Not set up" };
    if (input.backupCount === null || input.backupCount === undefined)
      return unavailableIndicator();
    return input.backupCount > 0
      ? { status: "ok", value: "Saved" }
      : { status: "warn", value: "Not set up" };
  })();

  const activeDevices: SecurityIndicator = (() => {
    if (!countsTrusted) return unavailableIndicator();
    if (input.deviceCount === null || input.deviceCount === undefined)
      return unavailableIndicator();
    return { status: "neutral", value: String(input.deviceCount) };
  })();

  return {
    twoFactor,
    backupCodes,
    email,
    activeDevices,
    unavailable: [backupCodes, activeDevices].some(
      (indicator) => indicator.status === "unavailable",
    ),
  };
}
