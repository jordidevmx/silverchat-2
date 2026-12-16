import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { useAuthText } from "./i18n";

const WIDGET_WIDTH = 300;
const WIDGET_HEIGHT = 65;

type TurnstileFieldProps = {
  action: "login" | "signup" | "resend";
  widgetRef: RefObject<TurnstileInstance | null>;
  unavailable: boolean;
  onToken: (token: string | null) => void;
  onUnavailable: (unavailable: boolean) => void;
};

/** One contained Turnstile surface shared by the login, signup and resend forms. */
export function TurnstileField({
  action,
  widgetRef,
  unavailable,
  onToken,
  onUnavailable,
}: TurnstileFieldProps) {
  const t = useAuthText();
  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(Math.min(1, width / WIDGET_WIDTH));
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const markUnavailable = () => {
    onToken(null);
    onUnavailable(true);
  };

  return (
    <div className="turnstile-field">
      <div
        ref={viewport}
        className="turnstile-viewport"
        style={{ height: `${WIDGET_HEIGHT * scale}px` }}
      >
        <div className="turnstile-scaler" style={{ transform: `scale(${scale})` }}>
          <Turnstile
            ref={widgetRef}
            siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
            options={{
              theme: "auto",
              size: "flexible",
              appearance: "always",
              action,
              feedbackEnabled: false,
              offlabelShowHelp: false,
            }}
            onSuccess={(value) => {
              onUnavailable(false);
              onToken(value);
            }}
            onError={markUnavailable}
            onTimeout={markUnavailable}
            onUnsupported={markUnavailable}
            onExpire={() => onToken(null)}
            scriptOptions={{ onError: markUnavailable }}
          />
        </div>
      </div>
      {unavailable ? (
        <div className="turnstile-fallback">
          <InlineError>
            {t("We couldn’t verify your browser. Reload the page and try again.")}
          </InlineError>
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            {t("Reload page")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
