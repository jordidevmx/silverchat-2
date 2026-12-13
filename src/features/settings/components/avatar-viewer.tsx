import { X } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  createContext,
  type PropsWithChildren,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import {
  type AvatarViewerRect,
  circleRadius,
  computeFlipTransform,
} from "@/lib/avatar-viewer-flip";
import { cn } from "@/lib/utils";
import { useAvatarUrl } from "../hooks/useAvatar";
import "@/styles/avatar-viewer.css";

type AvatarViewerRequest = {
  src: string;
  name: string;
  source: HTMLElement;
};

type AvatarViewerContextValue = {
  open: (request: AvatarViewerRequest) => void;
};

const AvatarViewerContext = createContext<AvatarViewerContextValue | null>(null);

export function useAvatarViewer() {
  return useContext(AvatarViewerContext);
}

export function AvatarViewerProvider({ children }: PropsWithChildren) {
  const [request, setRequest] = useState<AvatarViewerRequest | null>(null);
  const open = useCallback((next: AvatarViewerRequest) => setRequest(next), []);
  const close = useCallback(() => setRequest(null), []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <AvatarViewerContext.Provider value={value}>
      {children}
      {request && <AvatarViewerDialog {...request} onClose={close} />}
    </AvatarViewerContext.Provider>
  );
}

function readDuration(name: string, fallback: number): number {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!raw) return fallback;
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  if (raw.endsWith("ms")) return value;
  if (raw.endsWith("s")) return value * 1000;
  return fallback;
}

function readEase(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return (
    getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || fallback
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function rectOf(element: Element): AvatarViewerRect {
  const rect = element.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

function borderRadiusOf(element: Element): number {
  const value = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
  return Number.isFinite(value) ? value : 0;
}

function AvatarViewerDialog({
  src,
  name,
  source,
  onClose,
}: AvatarViewerRequest & { onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imageButtonRef = useRef<HTMLButtonElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const sourceRectRef = useRef<AvatarViewerRect>(rectOf(source));
  const sourceVisibilityRef = useRef(source.style.visibility);
  const animationsRef = useRef<Animation[]>([]);
  const startedRef = useRef(false);
  const closingRef = useRef(false);
  const closedRef = useRef(false);
  const pendingFlipRef = useRef<{ rect: AvatarViewerRect; radius: number } | null>(null);
  const [stage, setStage] = useState<1 | 2>(1);
  const [aspect, setAspect] = useState(1);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [closing, setClosing] = useState(false);

  const markReady = useCallback(() => {
    const image = imageRef.current;
    if (image?.naturalWidth && image.naturalHeight)
      setAspect(image.naturalWidth / image.naturalHeight);
    setReady(true);
  }, []);

  const remember = useCallback((animation: Animation) => {
    animationsRef.current.push(animation);
    animation.finished
      .then(() => animation.cancel())
      .catch(() => {
        animation.cancel();
      });
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    sourceRectRef.current = rectOf(source);
    source.style.visibility = "hidden";
    if (dialog && !dialog.open) dialog.showModal();
    (imageButtonRef.current ?? closeButtonRef.current)?.focus();
    return () => {
      for (const animation of animationsRef.current) animation.cancel();
      source.style.visibility = sourceVisibilityRef.current;
      if (dialog?.open) dialog.close();
    };
  }, [source]);

  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) markReady();
  }, [markReady]);

  useEffect(() => {
    if (unavailable) closeButtonRef.current?.focus();
  }, [unavailable]);

  useLayoutEffect(() => {
    if (!ready || startedRef.current) return;
    startedRef.current = true;
    const element = imageButtonRef.current;
    if (!element) return;
    if (prefersReducedMotion()) return;
    const target = rectOf(element);
    const endRadius = borderRadiusOf(element);
    const duration = readDuration("--duration-slow", 300);
    const easing = readEase("cubic-bezier(0.2, 0, 0, 1)");
    remember(
      element.animate(
        [
          {
            transform: computeFlipTransform(sourceRectRef.current, target),
            borderRadius: `${circleRadius(target)}px`,
          },
          { transform: "none", borderRadius: `${endRadius}px` },
        ],
        { duration, easing, fill: "both" },
      ),
    );
    if (backdropRef.current) {
      remember(
        backdropRef.current.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration,
          easing,
          fill: "both",
        }),
      );
    }
  }, [ready, remember]);

  useLayoutEffect(() => {
    const pending = pendingFlipRef.current;
    if (!pending) return;
    pendingFlipRef.current = null;
    const element = imageButtonRef.current;
    if (!element || prefersReducedMotion()) return;
    const target = rectOf(element);
    const endRadius = borderRadiusOf(element);
    const easing = readEase("cubic-bezier(0.2, 0, 0, 1)");
    remember(
      element.animate(
        [
          {
            transform: computeFlipTransform(pending.rect, target),
            borderRadius: `${pending.radius}px`,
          },
          { transform: "none", borderRadius: `${endRadius}px` },
        ],
        { duration: readDuration("--duration-slow", 300), easing, fill: "both" },
      ),
    );
  });

  const finishClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    source.style.visibility = sourceVisibilityRef.current;
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    onClose();
  }, [onClose, source]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    for (const animation of animationsRef.current) animation.cancel();
    animationsRef.current = [];
    const element = imageButtonRef.current;
    if (prefersReducedMotion() || !element || !source.isConnected) {
      finishClose();
      return;
    }
    const target = rectOf(source);
    const current = rectOf(element);
    const radius = borderRadiusOf(element);
    const easing = readEase("cubic-bezier(0.2, 0, 0, 1)");
    const animation = element.animate(
      [
        { transform: "none", borderRadius: `${radius}px` },
        {
          transform: computeFlipTransform(target, current),
          borderRadius: `${circleRadius(current)}px`,
        },
      ],
      {
        duration: readDuration("--duration-base", 200),
        easing,
        fill: "both",
      },
    );
    animationsRef.current.push(animation);
    animation.finished.then(finishClose).catch(finishClose);
    if (backdropRef.current) {
      const backdrop = backdropRef.current.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: readDuration("--duration-base", 200),
        easing,
        fill: "both",
      });
      animationsRef.current.push(backdrop);
      backdrop.finished.then(() => backdrop.cancel()).catch(() => {});
    }
  }, [finishClose, source]);

  const toggleStage = () => {
    if (closingRef.current) return;
    const next = stage === 1 ? 2 : 1;
    const element = imageButtonRef.current;
    if (prefersReducedMotion() || !element) {
      setStage(next);
      return;
    }
    for (const animation of animationsRef.current) animation.cancel();
    animationsRef.current = [];
    pendingFlipRef.current = { rect: rectOf(element), radius: borderRadiusOf(element) };
    setStage(next);
  };

  return (
    <dialog
      ref={dialogRef}
      className="avatar-viewer"
      data-stage={stage}
      data-ready={ready ? "true" : undefined}
      data-closing={closing ? "true" : undefined}
      style={{ "--avatar-viewer-aspect": aspect } as CSSProperties}
      aria-label={t("Photo of {name}", { name })}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div
        ref={backdropRef}
        className="avatar-viewer-backdrop"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div className="avatar-viewer-chrome">
        <strong className="avatar-viewer-name" aria-hidden={stage === 2 ? "true" : undefined}>
          {name}
        </strong>
        <button
          ref={closeButtonRef}
          type="button"
          className="avatar-viewer-close"
          aria-label={t("Close photo")}
          onClick={requestClose}
          disabled={closing}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="avatar-viewer-stage">
        {unavailable ? (
          <p className="avatar-viewer-error" role="status">
            {t("Photo unavailable")}
          </p>
        ) : (
          <button
            ref={imageButtonRef}
            type="button"
            className="avatar-viewer-image"
            aria-label={stage === 1 ? t("View full screen") : t("Exit full screen")}
            onClick={toggleStage}
            disabled={closing}
          >
            <img
              ref={imageRef}
              src={src}
              alt=""
              draggable={false}
              onLoad={markReady}
              onError={() => {
                setUnavailable(true);
                setReady(true);
              }}
            />
          </button>
        )}
      </div>
    </dialog>
  );
}

export function AvatarViewerOverlay({
  profile,
  name,
  sourceRef,
  className,
  consumedRef,
  interaction,
}: {
  profile: { id?: string | null; avatar_url?: string | null };
  name: string;
  sourceRef?: RefObject<HTMLElement | null>;
  className?: string;
  consumedRef?: { current: boolean };
  interaction?: ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const { t } = useI18n();
  const viewer = useAvatarViewer();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [requested, setRequested] = useState(false);
  const url = useAvatarUrl(profile.avatar_url, { enabled: requested });

  const open = useCallback(() => {
    const element = sourceRef?.current ?? buttonRef.current;
    if (!element?.isConnected || !url.data || !viewer) return false;
    if (consumedRef?.current) {
      consumedRef.current = false;
      return false;
    }
    viewer.open({ src: url.data, name, source: element });
    return true;
  }, [consumedRef, name, sourceRef, url.data, viewer]);

  useEffect(() => {
    if (!requested || !url.data) return;
    setRequested(false);
    open();
  }, [requested, url.data, open]);

  if (!viewer || !profile.avatar_url) return null;

  return (
    <button
      {...interaction}
      ref={buttonRef}
      type="button"
      data-slot="avatar-viewer-overlay"
      className={cn("avatar-view-overlay", className)}
      aria-label={t("View photo of {name}", { name })}
      onClick={() => {
        if (consumedRef?.current) {
          consumedRef.current = false;
          return;
        }
        if (url.data) open();
        else setRequested(true);
      }}
    />
  );
}
