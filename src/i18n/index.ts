import type { Language } from "../lib/language-registry.ts";
import { es } from "./locales/es.ts";

export type TranslationParams = Record<string, string | number>;

/**
 * Per-language overrides keyed by the English source string.
 *
 * English itself needs no catalog: the source string is the key and the
 * fallback. `es` keeps only the entries that are not already inline in the
 * existing feature dictionaries, while any future language file can translate
 * the whole app by providing these keys.
 */
export const catalogs: Partial<Record<Language, Record<string, string>>> = {
  es,
};

const PLACEHOLDER = /\{(\w+)\}/g;

export function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(PLACEHOLDER, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

/**
 * Resolves a source string through the catalog with English as the fallback.
 * Use it for strings that only have an English source (new copy).
 */
export function translate(
  language: Language,
  source: string,
  params?: TranslationParams,
): string {
  return interpolate(catalogs[language]?.[source] ?? source, params);
}

/**
 * Resolves a string that already carries its inline Spanish translation.
 *
 * Order: active-language catalog → inline Spanish for `es` → English source.
 * This keeps every existing `say(en, es)` call working while letting a new
 * language override it from its catalog.
 */
export function localize(
  language: Language,
  source: string,
  spanish: string,
  params?: TranslationParams,
): string {
  const template = catalogs[language]?.[source] ?? (language === "es" ? spanish : source);
  return interpolate(template, params);
}
