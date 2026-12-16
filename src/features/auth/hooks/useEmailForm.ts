import { zodResolver } from "@hookform/resolvers/zod";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { useRouter } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { captchaMode } from "@/features/auth/captcha";
import { useRedirectWhenAuthenticated } from "@/features/auth/hooks/useRedirectWhenAuthenticated";
import { missingAccountSignupHref, safeRedirect, searchParams } from "@/features/auth/navigation";
import { emailSchema } from "@/features/auth/schemas";
import { AuthError } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
export function useEmailForm({ signup = false }: { signup?: boolean }) {
  const auth = useAuth();
  const router = useRouter();
  const widget = useRef<TurnstileInstance>(null);
  const [token, setToken] = useState<string | null>(null);
  const [captchaUnavailable, setCaptchaUnavailable] = useState(false);
  const captcha = captchaMode({
    signup,
    siteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
    isProd: import.meta.env.PROD,
  });
  const params = searchParams();
  const emailParam = signup ? params.get("email") : null;
  const initialEmail = emailParam && emailParam.length <= 254 ? emailParam : "";
  const notice =
    signup && params.get("notice") === "account_not_found" ? "account_not_found" : null;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: initialEmail } });
  const redirect = safeRedirect(params.get("redirect"));
  useRedirectWhenAuthenticated(redirect);
  const submit = handleSubmit(async ({ email }) => {
    try {
      await auth.signIn(email, signup ? "signup" : "login", redirect, token ?? undefined);
      await router.navigate({
        href: `/auth/check-email?${new URLSearchParams({ email, redirect, mode: signup ? "signup" : "login" })}`,
      });
    } catch (error) {
      if (!signup && error instanceof AuthError && error.code === "account_not_found") {
        await router.navigate({ href: missingAccountSignupHref(email, redirect) });
        return;
      }
      setError("root", {
        message:
          error instanceof AuthError && error.code === "captcha_failed"
            ? "Verification expired. Please try again."
            : error instanceof AuthError && error.status === 429
              ? "Too many attempts. Try again in a few minutes."
              : "We couldn’t send a link. Please try again in a moment.",
      });
    } finally {
      setToken(null);
      widget.current?.reset();
    }
  });
  return {
    auth,
    widget,
    setToken,
    token,
    captcha,
    captchaUnavailable,
    setCaptchaUnavailable,
    register,
    errors,
    isSubmitting,
    redirect,
    notice,
    submit,
  };
}
