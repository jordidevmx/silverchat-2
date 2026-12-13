import { Turnstile } from "@marsidev/react-turnstile";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthFrame, InlineError } from "@/features/auth/components";
import { useCheckEmail } from "@/features/auth/hooks/useCheckEmail";
import { useAuthText } from "@/features/auth/i18n";
import { safeRedirect } from "@/features/auth/navigation";
export function CheckEmailPage() {
  const {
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
  } = useCheckEmail();
  const t = useAuthText();
  const needsToken = captcha !== "disabled";
  const markCaptchaUnavailable = () => {
    setToken(null);
    setCaptchaUnavailable(true);
  };
  return (
    <AuthFrame title={t("Check your email")}>
      <Mail className="feature-icon" size={40} strokeWidth={1.75} aria-hidden="true" />
      <p>
        {t("We sent a magic link to")} <strong>{email || t("your email")}</strong>.{" "}
        {t("Click it to continue. The link expires in 10 minutes.")}
      </p>
      <p className="quiet-note">
        {t(
          "Keep this window open. Open the link in the same browser on this device, then return here to continue.",
        )}
      </p>
      {captcha === "required" ? (
        <Turnstile
          ref={widget}
          siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
          options={{
            theme: "auto",
            size: "flexible",
            appearance: "interaction-only",
            action: "resend",
          }}
          onSuccess={(value) => {
            setCaptchaUnavailable(false);
            setToken(value);
          }}
          onError={markCaptchaUnavailable}
          onTimeout={markCaptchaUnavailable}
          onUnsupported={markCaptchaUnavailable}
          onExpire={() => setToken(null)}
          scriptOptions={{ onError: markCaptchaUnavailable }}
        />
      ) : captcha === "unavailable" ? (
        <InlineError>
          {t("Sign-in is temporarily unavailable. Please try again later.")}
        </InlineError>
      ) : null}
      {captcha === "required" && captchaUnavailable ? (
        <InlineError>
          {t("We couldn’t verify your browser. Reload the page and try again.")}
        </InlineError>
      ) : null}
      <Button
        type="button"
        disabled={remaining > 0 || busy || !email || (needsToken && !token)}
        onClick={resend}
      >
        {busy
          ? t("Sending…")
          : remaining > 0
            ? t("Resend in {seconds}s", "Reenviar en {seconds}s", { seconds: remaining })
            : t("Resend email")}
      </Button>
      <p role="status">{t(message)}</p>
      <InlineError>{t(error)}</InlineError>
      <a
        href={`/auth/${params.get("mode") === "signup" ? "signup" : "login"}?${new URLSearchParams({ redirect: safeRedirect(params.get("redirect")) })}`}
      >
        {t("Change email")}
      </a>
      <p className="quiet-note">{t("Didn’t receive it? Check your spam folder.")}</p>
    </AuthFrame>
  );
}
