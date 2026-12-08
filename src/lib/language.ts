import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  type Language,
  matchLanguageTag,
} from "./language-registry.ts";
import { readRawPreference, writePreference } from "./preferences.ts";

export {
  DEFAULT_LANGUAGE,
  getLanguageOption,
  isSupportedLanguage,
  LANGUAGE_OPTIONS,
  type Language,
  matchLanguageTag,
  SUPPORTED_LANGUAGES,
} from "./language-registry.ts";

/**
 * Resolves the first language tag the app supports, ignoring region and script
 * subtags: `es-MX` and `es-ES` both resolve to `es`.
 */
export function matchDeviceLanguage(
  tags: readonly string[],
  fallback: Language = DEFAULT_LANGUAGE,
): Language {
  for (const tag of tags) {
    const match = matchLanguageTag(tag);
    if (match) return match;
  }
  return fallback;
}

/** The language the device asks for, used when no stored preference is valid. */
export function detectDeviceLanguage(): Language {
  if (typeof navigator === "undefined") return DEFAULT_LANGUAGE;
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  return matchDeviceLanguage(tags.filter(Boolean));
}

/** The single stored language key, validated against the registry allow-list. */
export function readStoredLanguage(): Language | null {
  const value = readRawPreference("language");
  return isSupportedLanguage(value) ? value : null;
}

/** Persists the resolved language under the single, stable key. */
export function storeLanguage(language: Language) {
  writePreference("language", language);
}

/**
 * The account language counts only after the user chose it explicitly. Legacy
 * rows without the marker (`undefined`) keep the account language, matching the
 * previous behavior until the migration backfills the column.
 */
export function resolveEffectiveLanguage({
  accountLanguage,
  languageExplicit,
  deviceLanguage,
}: {
  accountLanguage: Language | null | undefined;
  languageExplicit: boolean | null | undefined;
  deviceLanguage: Language;
}): Language {
  if (!accountLanguage) return deviceLanguage;
  if (languageExplicit === false) return deviceLanguage;
  return accountLanguage;
}
