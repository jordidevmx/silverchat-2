export type CaptchaMode = "disabled" | "required" | "unavailable";

type CaptchaModeInput = {
  signup: boolean;
  siteKey: string | undefined;
  isProd: boolean;
};

/**
 * Turns the build-time Turnstile key and the auth mode into the widget state.
 *
 * Signup always needs a key. Login and resend only allow the missing-key bypass
 * in development so the existing browser suites can run without Cloudflare;
 * production fails closed instead of silently sending an unverified request.
 */
export function captchaMode({ signup, siteKey, isProd }: CaptchaModeInput): CaptchaMode {
  if (siteKey) return "required";
  if (signup || isProd) return "unavailable";
  return "disabled";
}
