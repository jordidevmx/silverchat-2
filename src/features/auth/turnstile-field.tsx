import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { useAuthText } from "./i18n";

const WIDGET_WIDTH = 300;
// Cloudflare does not always fire onError/onTimeout when the challenge request
// never resolves; bound the pending state so the form explains the failure.
const LOAD_TIMEOUT_MS = 15_000;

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
  const widgetHost = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [widgetHeight, setWidgetHeight] = useState(0);

  useLayoutEffect(() => {
    const element = viewport.current;
    const host = widgetHost.current;
    if (!element) return;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(Math.min(1, width / WIDGET_WIDTH));
      if (host) setWidgetHeight(host.offsetHeight);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (host) observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const loadTimeout = useRef<number | null>(null);
  const clearLoadTimeout = useCallback(() => {
    if (loadTimeout.current !== null) {
      window.clearTimeout(loadTimeout.current);
      loadTimeout.current = null;
    }
  }, []);
  const markUnavailable = useCallback(() => {
    clearLoadTimeout();
    onToken(null);
    onUnavailable(true);
  }, [clearLoadTimeout, onToken, onUnavailable]);

  useEffect(() => {
    loadTimeout.current = window.setTimeout(markUnavailable, LOAD_TIMEOUT_MS);
    return clearLoadTimeout;
  }, [clearLoadTimeout, markUnavailable]);

  return (
    <div className="turnstile-field">
      <div
        ref={viewport}
        className="turnstile-viewport"
        style={{ height: `${widgetHeight * scale}px` }}
      >
        <div className="turnstile-scaler" style={{ transform: `scale(${scale})` }}>
          <div ref={widgetHost}>
            <Turnstile
              ref={widgetRef}
              siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
              options={{
                theme: "auto",
                size: "flexible",
                appearance: "interaction-only",
                action,
                feedbackEnabled: false,
                offlabelShowHelp: false,
              }}
              onSuccess={(value) => {
                clearLoadTimeout();
                onUnavailable(false);
                onToken(value);
              }}
              onBeforeInteractive={clearLoadTimeout}
              onAfterInteractive={clearLoadTimeout}
              onError={markUnavailable}
              onTimeout={markUnavailable}
              onUnsupported={markUnavailable}
              onExpire={() => onToken(null)}
              scriptOptions={{ onError: markUnavailable }}
            />
          </div>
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
