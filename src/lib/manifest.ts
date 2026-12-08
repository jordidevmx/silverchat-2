import type { Language } from "./language.ts";

/** Static manifests keep the native install UI in the app's current language. */
export const MANIFEST_HREF: Record<Language, string> = {
  en: "/manifest.json",
  es: "/manifest.es.json",
};

export function manifestHref(language: Language) {
  return MANIFEST_HREF[language];
}

export function applyManifestLanguage(language: Language) {
  if (typeof document === "undefined") return;
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!link) return;
  const href = manifestHref(language);
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}
