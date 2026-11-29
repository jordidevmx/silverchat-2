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
 * have filtered silently. A verified factor requires AAL2 before a zero backup
 * count is treated as authoritative; missing factors are never reported as
 * "disabled". Active devices are fetched independently, but their exact total
 * is authoritative only under the complete effective RLS contract: AAL2, or
 * no verified factor. An MFA-filtered zero is never reported as a real total.
 */
export function deriveSecuritySummary(input: SecuritySummaryInput): SecuritySummary {
  const email: SecurityIndicator = { status: "ok", value: "Verified" };
  if (input.failed) {
    const unavailable = unavailableIndicator();
    return {
      twoFactor: unavailable,
      backupCodes: unavailable,
      email,
      activeDevices: unavailable,
      unavailable: true,
    };
  }

  const factorsUnavailable = input.factorsState === "unavailable";
  const twoFactor: SecurityIndicator = factorsUnavailable
    ? unavailableIndicator()
    : input.factorsState === "verified"
      ? { status: "ok", value: "Enabled" }
      : { status: "warn", value: "Not enabled" };

  const backupCodes: SecurityIndicator = (() => {
    if (factorsUnavailable) return unavailableIndicator();
    const countsTrusted = input.factorsState !== "verified" || input.assurance === "aal2";
    if (!countsTrusted) return unavailableIndicator();
    if (input.factorsState !== "verified") return { status: "warn", value: "Not set up" };
    if (input.backupCount === null || input.backupCount === undefined)
      return unavailableIndicator();
    return input.backupCount > 0
      ? { status: "ok", value: "Saved" }
      : { status: "warn", value: "Not set up" };
  })();

  // Effective device RLS = 0002 ownership AND 0004's restrictive
  // `mfa_assurance_required`: rows are visible only with AAL2 or when the
  // server has no verified factor. A verified factor at AAL1 (or unknown
  // factor metadata at AAL1) can yield a filtered zero, so only an assured
  // count is authoritative. The query still runs independently for everyone.
  const deviceAssured =
    input.assurance === "aal2" ||
    (input.factorsState !== "verified" && input.factorsState !== "unavailable");
  const activeDevices: SecurityIndicator =
    !deviceAssured || input.deviceCount === null || input.deviceCount === undefined
      ? unavailableIndicator()
      : { status: "neutral", value: String(input.deviceCount) };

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
