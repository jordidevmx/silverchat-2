const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]';

/**
 * Resolves a CSS custom property to a serialized color the browser accepts in
 * `meta[name="theme-color"]`. Using a throwaway element lets the browser handle
 * oklch/color-mix conversion instead of duplicating the palette in JavaScript.
 */
function resolveColor(variable: string): string | null {
  if (typeof document === "undefined" || !document.body) return null;
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.color = `var(${variable})`;
  document.body.append(probe);
  try {
    const value = getComputedStyle(probe).color.trim();
    return value && value !== "rgba(0, 0, 0, 0)" ? value : null;
  } finally {
    probe.remove();
  }
}

/**
 * Keeps the browser/PWA chrome (Android status/navigation bars and supported
 * desktop window frames) in sync with the user's effective accent, in both
 * light and dark mode. The static manifest value remains the launch fallback.
 */
export function syncThemeColor() {
  if (typeof document === "undefined") return;
  const content = resolveColor("--primary");
  if (!content) return;

  let meta = document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  if (meta.content !== content) meta.content = content;
}
