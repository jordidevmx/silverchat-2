import type { Context } from "@netlify/functions";
import { z } from "zod";
import { isSupportedLanguage } from "../../src/lib/language-registry.ts";
import { buildSetCookie, parseCookies, REDIRECT_COOKIE } from "./_lib/cookies.ts";
import { guard, json, safeRedirect } from "./_lib/cors.ts";
import { RESEND_COOKIE, resendGrant, validResend } from "./_lib/resend.ts";
import { pkceClient, required } from "./_lib/supabase-admin.ts";

const schema = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.trim().toLowerCase()),
  mode: z.enum(["login", "signup", "resend"]).default("login"),
  turnstileToken: z.string().max(2048).optional(),
  redirect: z.string().max(2048).optional(),
  language: z.string().refine(isSupportedLanguage).optional(),
});
export default async function handler(req: Request, _context: Context): Promise<Response> {
  const denied = guard(req);
  if (denied) return denied;
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: "invalid_request" }, 400);
  try {
    const { email, mode, turnstileToken, redirect, language } = body.data;
    // Supabase validates the token. A missing token still reaches GoTrue so the
    // client-first rollout and the local CAPTCHA-disabled setup keep working.
    const headers = new Headers();
    const isResend =
      mode === "resend" &&
      validResend(parseCookies(req.headers.get("cookie"))[RESEND_COOKIE], email);
    headers.append("Set-Cookie", buildSetCookie(REDIRECT_COOKIE, safeRedirect(redirect), 600));
    // Keep emailRedirectTo query-free so it matches the exact callback allowlist entry.
    const callback = new URL("/api/auth/callback", required("SITE_URL"));
    const { error } = await pkceClient(req, headers).auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: mode === "signup" || isResend,
        emailRedirectTo: callback.href,
        ...(turnstileToken ? { captchaToken: turnstileToken } : {}),
        ...(language ? { data: { language } } : {}),
      },
    });
    if (error) {
      // Status and code only: the address is user data and must never reach logs.
      console.error("[auth-signin] otp_failed", { status: error.status, code: error.code });
      // Project-wide throttle: surfacing it reveals nothing about the account.
      if (error.status === 429) return json({ error: "rate_limited" }, 429, headers);
      // A CAPTCHA rejection is actionable (refresh the widget), not an enumeration signal.
      if (error.code === "captcha_failed") return json({ error: "captcha_failed" }, 400, headers);
    }
    // Grant a resend only after Supabase accepted the signup request.
    if (!error && mode === "signup") {
      headers.append("Set-Cookie", buildSetCookie(RESEND_COOKIE, resendGrant(email), 600));
    }
    // Every other outcome stays uniform so this endpoint cannot enumerate accounts.
    return json({ ok: true }, 200, headers);
  } catch {
    return json({ error: "signin_unavailable" }, 503);
  }
}
