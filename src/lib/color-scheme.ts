const COLOR_SCHEME_SELECTOR = 'meta[name="color-scheme"]';

/**
 * Keeps the pre-CSS color scheme hint aligned with the resolved app theme so the
 * browser paints the initial canvas with the right surface instead of white.
 */
export function syncColorScheme() {
  if (typeof document === "undefined") return;
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const content = dark ? "dark" : "light";

  let meta = document.querySelector<HTMLMetaElement>(COLOR_SCHEME_SELECTOR);
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.append(meta);
  }
  if (meta.content !== content) meta.content = content;
}
