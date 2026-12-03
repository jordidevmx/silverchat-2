import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthFrame } from "@/features/auth/components";
import { useAuthText } from "@/features/auth/i18n";

export function EmailChangePendingPage() {
  const t = useAuthText();
  return (
    <AuthFrame
      title={t("First email confirmed")}
      subtitle={t("One more step to finish updating your email.")}
    >
      <MailCheck className="feature-icon" size={40} strokeWidth={1.75} aria-hidden="true" />
      <p>
        {t(
          "We verified this address. Open the confirmation link sent to your other email address to complete the change.",
        )}
      </p>
      <Button asChild>
        <a href="/settings/account">{t("Go to account settings")}</a>
      </Button>
      <Button variant="outline" asChild>
        <a href="/auth/login">{t("Back to sign in")}</a>
      </Button>
    </AuthFrame>
  );
}
