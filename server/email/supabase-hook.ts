import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { renderAuthEmail } from "./templates/index.ts";
import {
  type AuthEmailTemplateId,
  type EmailProvider,
  type Locale,
  SUPPORTED_LOCALES,
} from "./types.ts";

const WEBHOOK_TOLERANCE_SECONDS = 300;

const hookPayloadSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.string().min(1),
    new_email: z.string().optional(),
    user_metadata: z.record(z.string(), z.unknown()).optional(),
  }),
  email_data: z.object({
    token: z.string().optional(),
    token_hash: z.string().optional(),
    token_new: z.string().optional(),
    token_hash_new: z.string().optional(),
    old_email: z.string().optional(),
    email_action_type: z.string().min(1),
    redirect_to: z.string().optional(),
    site_url: z.string().optional(),
  }),
});

export type SupabaseSendEmailPayload = z.infer<typeof hookPayloadSchema>;

export interface HookDependencies {
  hookSecret: string;
  siteUrl: string;
  provider: EmailProvider;
  resolveUserLocale: (userId: string) => Promise<Locale | null>;
}

function jsonResponse(data: unknown, status: number, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "no-store");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(JSON.stringify(data), { status, headers });
}

function parseLocale(value: unknown): Locale | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return (SUPPORTED_LOCALES as readonly string[]).includes(normalized)
    ? (normalized as Locale)
    : null;
}

export function verifyStandardWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const id = headers.get("webhook-id")?.trim();
  const timestampRaw = headers.get("webhook-timestamp")?.trim();
  const signatureHeader = headers.get("webhook-signature")?.trim();
  if (!id || !timestampRaw || !signatureHeader || !secret) return false;

  const timestamp = Number(timestampRaw);
  if (
    !Number.isInteger(timestamp) ||
    Math.abs(nowSeconds - timestamp) > WEBHOOK_TOLERANCE_SECONDS
  ) {
    return false;
  }

  const keyBase64 = secret.replace(/^(?:v1,)?whsec_/, "");
  const key = Buffer.from(keyBase64, "base64");
  if (key.length === 0) return false;

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();

  for (const part of signatureHeader.split(/\s+/)) {
    const [version, signatureBase64] = part.split(",", 2);
    if (version !== "v1" || !signatureBase64) continue;
    const candidate = Buffer.from(signatureBase64, "base64");
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return true;
    }
  }
  return false;
}

function buildCallbackUrl(siteUrl: string, tokenHash: string, type: string, next?: string): string {
  const url = new URL("/api/auth/callback", siteUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", type);
  if (next) {
    url.searchParams.set("next", next);
  }
  return url.href;
}

async function resolveLocale(
  payload: SupabaseSendEmailPayload,
  resolveUserLocale: (userId: string) => Promise<Locale | null>,
): Promise<Locale> {
  const metaLocale = parseLocale(payload.user.user_metadata?.language);
  const dbLocale = await resolveUserLocale(payload.user.id).catch(() => null);
  if (payload.email_data.email_action_type === "signup") {
    return metaLocale ?? dbLocale ?? "en";
  }
  return dbLocale ?? metaLocale ?? "en";
}

interface OutboundDispatch {
  to: string;
  template: AuthEmailTemplateId;
  variables: {
    actionUrl?: string;
    code?: string;
    currentEmail?: string;
    newEmail?: string;
    actionName?: string;
  };
}

function planDispatches(payload: SupabaseSendEmailPayload, siteUrl: string): OutboundDispatch[] {
  const { user, email_data: data } = payload;
  const actionType = data.email_action_type;

  switch (actionType) {
    case "magiclink":
    case "signup": {
      if (!data.token_hash) throw new Error(`Missing token_hash for ${actionType}`);
      const template: AuthEmailTemplateId = actionType === "signup" ? "signup_link" : "magic_link";
      return [
        {
          to: user.email,
          template,
          variables: {
            actionUrl: buildCallbackUrl(siteUrl, data.token_hash, actionType),
          },
        },
      ];
    }

    case "email_change": {
      const nextPath = "/settings/account";
      const jobs: OutboundDispatch[] = [];
      // Supabase GoTrue inverts email_change tokens when double_confirm_changes is enabled:
      // `token_hash_new` confirms the current address (`user.email`) and `token_hash` confirms `user.new_email`.
      if (user.new_email && data.token_hash_new) {
        jobs.push({
          to: user.email,
          template: "email_change_current",
          variables: {
            actionUrl: buildCallbackUrl(siteUrl, data.token_hash_new, "email_change", nextPath),
            currentEmail: user.email,
            newEmail: user.new_email,
          },
        });
      }
      if (data.token_hash) {
        jobs.push({
          to: user.new_email ?? user.email,
          template: "email_change_new",
          variables: {
            actionUrl: buildCallbackUrl(siteUrl, data.token_hash, "email_change", nextPath),
            currentEmail: user.email,
            newEmail: user.new_email ?? user.email,
          },
        });
      }
      if (jobs.length === 0) {
        throw new Error("Missing token_hash for email_change");
      }
      return jobs;
    }

    case "reauthentication": {
      if (!data.token) throw new Error("Missing token for reauthentication");
      return [
        {
          to: user.email,
          template: "reauthentication",
          variables: { code: data.token },
        },
      ];
    }

    case "email_changed_notification":
      return [
        {
          to: user.email,
          template: "security_email_changed",
          variables: {
            actionUrl: new URL("/settings/account", siteUrl).href,
            // This notification is emitted after the change completes, so
            // `user.email` is already the new address and `old_email` is the
            // address the account previously used.
            currentEmail: data.old_email,
            newEmail: user.email,
          },
        },
      ];

    case "mfa_factor_enrolled_notification":
      return [
        {
          to: user.email,
          template: "security_mfa_enrolled",
          variables: {
            actionUrl: new URL("/settings/security", siteUrl).href,
          },
        },
      ];

    case "mfa_factor_unenrolled_notification":
      return [
        {
          to: user.email,
          template: "security_mfa_unenrolled",
          variables: {
            actionUrl: new URL("/settings/security", siteUrl).href,
          },
        },
      ];

    default:
      return [
        {
          to: user.email,
          template: "security_notice",
          variables: {
            actionUrl: new URL("/settings/security", siteUrl).href,
            actionName: actionType,
          },
        },
      ];
  }
}

export async function handleSupabaseSendEmailHook(
  req: Request,
  deps: HookDependencies,
): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  }

  const rawBody = await req.text();
  if (!verifyStandardWebhook(rawBody, req.headers, deps.hookSecret)) {
    return jsonResponse({ error: "invalid_signature" }, 401);
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "invalid_payload" }, 400);
  }

  const parsed = hookPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return jsonResponse({ error: "invalid_payload" }, 400);
  }

  let dispatches: OutboundDispatch[];
  try {
    dispatches = planDispatches(parsed.data, deps.siteUrl);
  } catch {
    return jsonResponse({ error: "invalid_payload" }, 400);
  }

  try {
    const locale = await resolveLocale(parsed.data, deps.resolveUserLocale);
    for (const job of dispatches) {
      const rendered = renderAuthEmail({
        template: job.template,
        locale,
        variables: job.variables,
      });
      await deps.provider.send({
        to: job.to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags: [
          { name: "category", value: "auth" },
          { name: "template", value: job.template },
          { name: "locale", value: locale },
        ],
      });
    }
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "delivery_failed";
    console.error(`[auth-send-email] delivery failed: ${message}`);
    return jsonResponse({ error: "delivery_failed" }, 500);
  }
}
