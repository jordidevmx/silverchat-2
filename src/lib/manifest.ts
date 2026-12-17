import type { Language } from "./language.ts";

/** Static manifests keep the native install UI in the app's current language and theme. */
export const MANIFEST_HREF: Record<Language, { light: string; dark: string }> = {
  en: { light: "/manifest.json", dark: "/manifest-dark.json" },
  es: { light: "/manifest.es.json", dark: "/manifest-dark.es.json" },
};

export function manifestHref(language: Language, dark = false) {
  return MANIFEST_HREF[language][dark ? "dark" : "light"];
}

function applyManifest(language: Language, dark: boolean) {
  if (typeof document === "undefined") return;
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) return;
  const href = manifestHref(language, dark);
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

/** Reads the already-applied language and theme so either provider can sync the link. */
export function syncManifest() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const language: Language = root.lang === "es" ? "es" : "en";
  applyManifest(language, root.getAttribute("data-theme") === "dark");
}
