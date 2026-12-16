import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { captchaMode } from "@/features/auth/captcha";
import { useRedirectWhenAuthenticated } from "@/features/auth/hooks/useRedirectWhenAuthenticated";
import { missingAccountSignupHref, safeRedirect, searchParams } from "@/features/auth/navigation";
import { AuthError } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
export function useCheckEmail() {
  const auth = useAuth();
  const router = useRouter();
  const params = searchParams();
  const email = params.get("email") ?? "";
  const redirect = safeRedirect(params.get("redirect"));
  useRedirectWhenAuthenticated(redirect);
  const [remaining, setRemaining] = useState(60);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [captchaUnavailable, setCaptchaUnavailable] = useState(false);
  const widget = useRef<TurnstileInstance>(null);
  const captcha = captchaMode({
    signup: false,
    siteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
    isProd: import.meta.env.PROD,
  });
  useEffect(() => {
    const interval = setInterval(() => setRemaining((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(interval);
  }, []);
  const resend = async () => {
    setBusy(true);
    setError("");
    try {
      await auth.signIn(email, "resend", redirect, token ?? undefined);
      setRemaining(60);
      setMessage("Email sent again. Check your inbox.");
    } catch (error) {
      if (error instanceof AuthError && error.code === "account_not_found") {
        await router.navigate({ href: missingAccountSignupHref(email, redirect) });
        return;
      }
      setError(
        error instanceof AuthError && error.code === "captcha_failed"
          ? "Verification expired. Please try again."
          : error instanceof AuthError && error.status === 429
            ? "Too many attempts. Try again in a few minutes."
            : "We couldn’t send a link. Please try again in a moment.",
      );
    } finally {
      setBusy(false);
      setToken(null);
      widget.current?.reset();
    }
  };
  return {
    params,
    email,
    remaining,
    busy,
    message,
    error,
    resend,
    captcha,
    captchaUnavailable,
    setCaptchaUnavailable,
    token,
    widget,
    setToken,
  };
}
