export const SESSION_EXPIRED = "silverchat:session-expired";
export const SESSION_REVOKED = "silverchat:session-revoked";

/**
 * A 401 after a refresh means the session is gone. `session_revoked` is the
 * BFF's explicit device-revocation signal and deserves its own notice; other
 * 401s are ordinary expiry. TOTP failures stay on the verification surface.
 */
export function sessionEventForAuthError(error: { status: number; code: string }): string | null {
  if (error.status !== 401 || error.code === "invalid_totp") return null;
  return error.code === "session_revoked" ? SESSION_REVOKED : SESSION_EXPIRED;
}
