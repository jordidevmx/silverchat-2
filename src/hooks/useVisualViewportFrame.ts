import { useLayoutEffect } from "react";

const HEIGHT_PROPERTY = "--app-viewport-height";
const TOP_PROPERTY = "--app-viewport-top";
const KEYBOARD_OPEN_THRESHOLD = 120;

function readVisualViewportFrame() {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const offsetTop = viewport?.offsetTop ?? 0;
  return {
    height: Number.isFinite(height) && height > 0 ? height : window.innerHeight,
    offsetTop: Number.isFinite(offsetTop) && offsetTop > 0 ? offsetTop : 0,
  };
}

/**
 * Publishes the visual viewport bounds as CSS custom properties so fixed app frames
 * shrink above the mobile virtual keyboard instead of being panned off-screen.
 */
export function useVisualViewportFrame() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    let frame: number | undefined;
    let lastHeight = -1;
    let lastTop = -1;
    let lastKeyboardOpen: boolean | null = null;
    const apply = () => {
      frame = undefined;
      const { height, offsetTop } = readVisualViewportFrame();
      const keyboardOpen = window.innerHeight - height > KEYBOARD_OPEN_THRESHOLD;
      if (keyboardOpen !== lastKeyboardOpen) {
        lastKeyboardOpen = keyboardOpen;
        if (keyboardOpen) root.setAttribute("data-virtual-keyboard", "open");
        else root.removeAttribute("data-virtual-keyboard");
      }
      if (height === lastHeight && offsetTop === lastTop) return;
      lastHeight = height;
      lastTop = offsetTop;
      root.style.setProperty(HEIGHT_PROPERTY, `${height}px`);
      root.style.setProperty(TOP_PROPERTY, `${offsetTop}px`);
    };
    const schedule = () => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(apply);
    };

    apply();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      root.style.removeProperty(HEIGHT_PROPERTY);
      root.style.removeProperty(TOP_PROPERTY);
      root.removeAttribute("data-virtual-keyboard");
    };
  }, []);
}
