export type SigningFailure =
  | { status: 404; error: "not_found" }
  | { status: 500; error: "signing_failed" };

const GROUP_INVITE_TOKEN_RE = /^[a-f0-9]{16,256}$/i;

/** Group invite tokens are generated as long hexadecimal capability strings. */
export function isValidGroupInviteToken(value: unknown): value is string {
  return typeof value === "string" && GROUP_INVITE_TOKEN_RE.test(value);
}

const NOT_FOUND: SigningFailure = { status: 404, error: "not_found" };
const SIGNING_FAILED: SigningFailure = { status: 500, error: "signing_failed" };

function toStatus(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d{3}$/.test(value.trim())) return Number(value.trim());
  return undefined;
}

/**
 * Distinguishes a missing Storage object from a real signing failure.
 * `@supabase/storage-js` wraps the API `statusCode` in several shapes, so the
 * 404 signal may only appear in `statusCode` while `status` is 400.
 */
export function classifySigningFailure(error: unknown): SigningFailure {
  if (!error || typeof error !== "object") return SIGNING_FAILED;

  const { status, statusCode, code, message } = error as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
  };
  const codeText = typeof code === "string" ? code.trim().toLowerCase() : "";
  const messageText = typeof message === "string" ? message.trim() : "";

  // A missing bucket is server misconfiguration, not a dead media object.
  if (
    codeText === "nosuchbucket" ||
    codeText === "bucket_not_found" ||
    /\bbucket\b/i.test(messageText)
  ) {
    return SIGNING_FAILED;
  }

  const httpStatus = toStatus(status);
  const apiStatus = toStatus(statusCode);

  // An explicit non-404/400 status is a real failure even when the body carries
  // a misleading not-found message or code.
  if (httpStatus !== undefined && httpStatus !== 400 && httpStatus !== 404) {
    return SIGNING_FAILED;
  }
  if (apiStatus !== undefined && apiStatus !== 400 && apiStatus !== 404) {
    return SIGNING_FAILED;
  }

  if (httpStatus === 404 || apiStatus === 404) return NOT_FOUND;
  if (codeText === "not_found" || codeText === "notfound" || codeText === "nosuchkey") {
    return NOT_FOUND;
  }
  // The generic not-found message is only trusted with an explicit 400 status
  // context (404 already returned above); on its own it could also describe a
  // missing bucket, which must stay a 500.
  if (
    (httpStatus === 400 || apiStatus === 400) &&
    /^(object not found|the resource was not found)\.?$/i.test(messageText)
  ) {
    return NOT_FOUND;
  }

  return SIGNING_FAILED;
}
