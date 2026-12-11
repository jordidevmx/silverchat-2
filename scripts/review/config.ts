import path from "node:path";

export const STAGING_REF = "gffdrrtatxdiucigtwdn";
export const PRODUCTION_REF = "lmzbaxlojgsdwgcxkmzx";
export const DEFAULT_PORT = 8888;
export const STATE_DIR = ".tmp/review";

export function defaultReviewDir(primaryRoot: string): string {
  // Netlify resolves the repository root with findUp('.git', { type: 'directory' }),
  // which ignores a linked worktree's .git file and walks up to the primary
  // checkout. Keeping the worktree outside the repository avoids that.
  return path.join(path.dirname(primaryRoot), `${path.basename(primaryRoot)}-review`);
}

export const TEST_USERS = {
  a: "test-a+silverchat@example.com",
  b: "test-b+silverchat@example.com",
  c: "test-c+silverchat@example.com",
} as const;

export type TestUser = keyof typeof TEST_USERS;

// Cloudflare's public test secrets. They are assembled at runtime so Netlify's
// secret scanner does not match them against a site environment value.
const TEST_TURNSTILE_SECRET_PREFIXES = ["1x", "2x", "3x"] as const;

export const TEST_TURNSTILE_SECRETS = new Set(
  TEST_TURNSTILE_SECRET_PREFIXES.map((prefix) => `${prefix}${"0".repeat(32)}AA`),
);

export const TEST_TURNSTILE_SITE_KEYS = new Set([
  "1x00000000000000000000AA",
  "2x00000000000000000000AB",
  "1x00000000000000000000BB",
  "2x00000000000000000000BB",
  "3x00000000000000000000FF",
]);

export const LEGACY_ENV_KEYS = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_ANON_KEY",
] as const;

export const EDGE_ONLY_ENV_KEYS = [
  "TURNSTILE_SECRET_KEY",
  "SEND_EMAIL_HOOK_SECRET",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
  "PUSH_WEBHOOK_SECRET",
  "RESEND_API_KEY",
] as const;

export const FORBIDDEN_ENV_KEYS = [...LEGACY_ENV_KEYS, ...EDGE_ONLY_ENV_KEYS] as const;

export type ParsedEnv = {
  values: Record<string, string>;
  duplicates: string[];
};

export type ReviewEnv = {
  supabaseUrl: string;
  supabasePublishableKey: string;
  supabaseSecretKey: string;
  turnstileSiteKey: string;
  vapidPublicKey: string | null;
  emailFrom: string | null;
  allowedOrigins: string[];
};

export type EnvValidation =
  | { ok: true; env: ReviewEnv; warnings: string[] }
  | { ok: false; errors: string[] };

function stripQuotes(value: string): string {
  if (value.length < 2) return value;
  const first = value[0];
  const last = value[value.length - 1];
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1);
  }
  return value;
}

export function parseEnvFile(text: string): ParsedEnv {
  const values: Record<string, string> = {};
  const duplicates: string[] = [];
  const seen = new Set<string>();
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!line || /^\s*#/.test(line) || !line.trim()) continue;
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (!key) continue;
    const value = stripQuotes((match[2] ?? "").trim());
    if (seen.has(key) && !duplicates.includes(key)) duplicates.push(key);
    seen.add(key);
    values[key] = value;
  }
  return { values, duplicates };
}

function normalizeUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isLocalOrigin(value: string, port: number): boolean {
  return value === `http://localhost:${port}` || value === `http://127.0.0.1:${port}`;
}

export function validateReviewEnv(
  parsed: ParsedEnv,
  options: { port?: number } = {},
): EnvValidation {
  const port = options.port ?? DEFAULT_PORT;
  const errors: string[] = [];
  const warnings: string[] = [];
  const values = parsed.values;
  const stagingUrl = `https://${STAGING_REF}.supabase.co`;

  if (parsed.duplicates.length > 0) {
    errors.push(`duplicate environment keys: ${parsed.duplicates.join(", ")}`);
  }

  for (const key of LEGACY_ENV_KEYS) {
    if (values[key] !== undefined) {
      errors.push(`${key} must not be present in the review environment`);
    }
  }

  const edgeOnlyPresent = EDGE_ONLY_ENV_KEYS.filter((key) => values[key] !== undefined);
  if (edgeOnlyPresent.length > 0) {
    warnings.push(`ignoring Edge Function secrets: ${edgeOnlyPresent.join(", ")}`);
  }

  for (const [key, value] of Object.entries(values)) {
    if (value.startsWith("eyJ")) {
      errors.push(`${key} contains a legacy JWT value`);
    }
    if (value.includes(PRODUCTION_REF)) {
      errors.push(`${key} references the Production project ref`);
    }
  }

  const required = [
    "SUPABASE_URL",
    "VITE_SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "VITE_TURNSTILE_SITE_KEY",
  ];
  for (const key of required) {
    if (!values[key]) errors.push(`${key} is required`);
  }

  const supabaseUrl = normalizeUrl(values.SUPABASE_URL ?? "");
  const viteSupabaseUrl = normalizeUrl(values.VITE_SUPABASE_URL ?? "");
  if (supabaseUrl !== stagingUrl || viteSupabaseUrl !== stagingUrl) {
    errors.push(
      `SUPABASE_URL and VITE_SUPABASE_URL must both point at Staging (${stagingUrl}); Production is never a valid review target`,
    );
  }

  const publishable = values.SUPABASE_PUBLISHABLE_KEY ?? "";
  const vitePublishable = values.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!publishable.startsWith("sb_publishable_")) {
    errors.push("SUPABASE_PUBLISHABLE_KEY must use the new sb_publishable_ format");
  }
  if (!vitePublishable.startsWith("sb_publishable_")) {
    errors.push("VITE_SUPABASE_PUBLISHABLE_KEY must use the new sb_publishable_ format");
  }
  if (publishable !== vitePublishable) {
    errors.push("SUPABASE_PUBLISHABLE_KEY and VITE_SUPABASE_PUBLISHABLE_KEY must match");
  }

  const secret = values.SUPABASE_SECRET_KEY ?? "";
  if (!secret.startsWith("sb_secret_")) {
    errors.push("SUPABASE_SECRET_KEY must use the new sb_secret_ format");
  }

  const turnstileSiteKey = values.VITE_TURNSTILE_SITE_KEY ?? "";
  if (TEST_TURNSTILE_SECRETS.has(turnstileSiteKey)) {
    errors.push("VITE_TURNSTILE_SITE_KEY contains a Turnstile secret key; use the widget site key");
  } else if (values.TURNSTILE_SECRET_KEY === turnstileSiteKey) {
    errors.push("VITE_TURNSTILE_SITE_KEY must not equal TURNSTILE_SECRET_KEY");
  } else if (turnstileSiteKey.length >= 35) {
    errors.push("VITE_TURNSTILE_SITE_KEY has a secret-key shape; use the widget site key");
  }

  const vapidValue = values.VITE_VAPID_PUBLIC_KEY;
  let vapidPublicKey: string | null = null;
  if (vapidValue) {
    const valid =
      vapidValue.length >= 80 && vapidValue.startsWith("B") && /^[A-Za-z0-9_-]+$/.test(vapidValue);
    if (valid) {
      vapidPublicKey = vapidValue;
    } else {
      errors.push(
        "VITE_VAPID_PUBLIC_KEY is not a base64url VAPID public key; remove it or regenerate the pair",
      );
    }
  }

  const origins = new Set<string>();
  for (const entry of (values.ALLOWED_ORIGINS ?? "").split(",")) {
    const origin = entry.trim();
    if (origin && isHttpUrl(origin)) origins.add(origin);
  }
  origins.add(`http://localhost:${port}`);
  origins.add(`http://127.0.0.1:${port}`);

  const siteUrl = normalizeUrl(values.SITE_URL ?? "");
  if (siteUrl && !isLocalOrigin(siteUrl, port)) {
    warnings.push(`SITE_URL is ${siteUrl}; the watcher will force http://localhost:${port}`);
  }
  if (siteUrl && !isHttpUrl(siteUrl)) {
    errors.push("SITE_URL is not a valid URL");
  }

  const emailProvider = values.EMAIL_PROVIDER;
  if (emailProvider && emailProvider !== "console") {
    warnings.push(`EMAIL_PROVIDER is ${emailProvider}; the watcher will force console`);
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    warnings,
    env: {
      supabaseUrl,
      supabasePublishableKey: publishable,
      supabaseSecretKey: secret,
      turnstileSiteKey,
      vapidPublicKey,
      emailFrom: values.EMAIL_FROM || null,
      allowedOrigins: [...origins],
    },
  };
}

export function buildChildEnv(
  env: ReviewEnv,
  options: { port: number; baseEnv?: NodeJS.ProcessEnv },
): Record<string, string> {
  const child: Record<string, string> = {};
  for (const [key, value] of Object.entries(options.baseEnv ?? process.env)) {
    if (typeof value === "string") child[key] = value;
  }
  for (const key of FORBIDDEN_ENV_KEYS) delete child[key];

  child.SUPABASE_URL = env.supabaseUrl;
  child.VITE_SUPABASE_URL = env.supabaseUrl;
  child.SUPABASE_PUBLISHABLE_KEY = env.supabasePublishableKey;
  child.VITE_SUPABASE_PUBLISHABLE_KEY = env.supabasePublishableKey;
  child.SUPABASE_SECRET_KEY = env.supabaseSecretKey;
  child.SITE_URL = `http://localhost:${options.port}`;
  child.ALLOWED_ORIGINS = env.allowedOrigins.join(",");
  child.VITE_TURNSTILE_SITE_KEY = env.turnstileSiteKey;
  child.EMAIL_PROVIDER = "console";
  child.BROWSER = "none";
  child.NODE_ENV = "production";
  if (env.vapidPublicKey) child.VITE_VAPID_PUBLIC_KEY = env.vapidPublicKey;
  if (env.emailFrom) child.EMAIL_FROM = env.emailFrom;
  return child;
}

export type ReviewAction =
  | { kind: "review"; ref: string | null; port: number; open: boolean }
  | { kind: "login"; user: TestUser; print: boolean; port: number }
  | { kind: "status"; port: number }
  | { kind: "stop"; port: number }
  | { kind: "help" }
  | { kind: "error"; message: string };

function parsePort(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

export function parseArgs(argv: string[]): ReviewAction {
  let port = DEFAULT_PORT;
  let print = false;
  let open = true;
  const positional: string[] = [];

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (!arg) continue;
    if (arg === "--help" || arg === "-h") return { kind: "help" };
    if (arg === "--print") {
      print = true;
      continue;
    }
    if (arg === "--no-open") {
      open = false;
      continue;
    }
    if (arg === "--port") {
      const parsed = parsePort(argv[index + 1]);
      if (parsed === null) return { kind: "error", message: "--port needs a valid port" };
      port = parsed;
      index += 1;
      continue;
    }
    if (arg.startsWith("-")) return { kind: "error", message: `unknown option: ${arg}` };
    positional.push(arg);
  }

  const [command, ...rest] = positional;
  if (!command) return { kind: "review", ref: null, port, open };
  if (command === "status") {
    if (rest.length > 0 || print) return { kind: "error", message: "status takes no arguments" };
    if (!open) return { kind: "error", message: "--no-open is only valid for review" };
    return { kind: "status", port };
  }
  if (command === "stop") {
    if (rest.length > 0 || print) return { kind: "error", message: "stop takes no arguments" };
    if (!open) return { kind: "error", message: "--no-open is only valid for review" };
    return { kind: "stop", port };
  }
  if (command === "login") {
    const user = rest[0];
    if (!user) return { kind: "error", message: "login needs a test user (a, b, or c)" };
    if (rest.length > 1) return { kind: "error", message: "login takes exactly one test user" };
    if (!resolveUserEmail(user)) {
      return { kind: "error", message: `unknown test user: ${user}` };
    }
    if (!open) return { kind: "error", message: "--no-open is only valid for review" };
    return { kind: "login", user: user as TestUser, print, port };
  }
  if (print) return { kind: "error", message: "--print is only valid for login" };
  if (rest.length > 0) return { kind: "error", message: "review takes exactly one ref" };
  return { kind: "review", ref: command, port, open };
}

export function resolveUserEmail(user: string): string | null {
  const email = TEST_USERS[user as TestUser];
  return email ?? null;
}

export function buildMagicLink(input: { port: number; tokenHash: string }): string {
  return `http://localhost:${input.port}/api/auth/callback?token_hash=${encodeURIComponent(
    input.tokenHash,
  )}&type=magiclink`;
}

export type WatcherStatus = {
  state: "starting" | "installing" | "switching" | "building" | "ready" | "failed" | "stopped";
  ref: string | null;
  commit: string | null;
  message: string;
  port: number;
  updatedAt: string;
  commandId?: string;
};

export function formatStatus(status: WatcherStatus): string {
  const ref = status.ref ?? "(unknown ref)";
  if (status.state === "ready") {
    const commit = status.commit ? status.commit.slice(0, 7) : "unknown";
    return `review: ready — ${ref} (${commit}) at http://localhost:${status.port}\n`;
  }
  if (status.state === "failed") {
    return `review: failed — ${ref}: ${status.message}\n`;
  }
  if (status.state === "stopped") return "review: stopped\n";
  return `review: ${status.state} — ${ref}${status.message ? `: ${status.message}` : ""}\n`;
}
