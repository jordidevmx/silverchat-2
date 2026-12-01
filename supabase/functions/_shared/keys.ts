// Supabase injects API keys into Edge Functions as JSON dictionaries
// (`SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`). New-format keys are not
// JWTs, so functions must read them from the dictionary instead of the legacy
// anon/service-role variables.
export function defaultKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const preferred = record.default;
  if (typeof preferred === "string" && preferred.trim()) return preferred.trim();
  for (const value of Object.values(record)) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function requireDefaultKey(raw: string | null | undefined, name: string): string {
  const key = defaultKey(raw);
  if (!key) throw new Error(`Missing Edge Function key dictionary: ${name}`);
  return key;
}
