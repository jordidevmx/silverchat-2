/**
 * Single source of truth for the languages SilverChat can render.
 *
 * Adding a language is a data change here plus a catalog in `src/i18n/locales`.
 * The rest of the app derives its allow-lists, pickers, and validation from
 * this registry so no `en`/`es` branches need to grow again.
 */
export interface LanguageOption {
  readonly code: string;
  readonly label: string;
  readonly nativeLabel: string;
  readonly dir: "ltr" | "rtl";
}

export const LANGUAGE_OPTIONS = [
  { code: "en", label: "English", nativeLabel: "English", dir: "ltr" },
  { code: "es", label: "Spanish", nativeLabel: "Español", dir: "ltr" },
] as const satisfies readonly LanguageOption[];

export type Language = (typeof LANGUAGE_OPTIONS)[number]["code"];

export const DEFAULT_LANGUAGE: Language = "en";

export const SUPPORTED_LANGUAGES: readonly Language[] = LANGUAGE_OPTIONS.map(
  (option) => option.code,
);

export function isSupportedLanguage(value: string | null | undefined): value is Language {
  return typeof value === "string" && LANGUAGE_OPTIONS.some((option) => option.code === value);
}

/** Resolves `es-MX`/`ES-es` to the primary supported subtag, or `null`. */
export function matchLanguageTag(tag: string): Language | null {
  const primary = tag.split("-")[0]?.trim().toLowerCase();
  return isSupportedLanguage(primary) ? primary : null;
}

export function getLanguageOption(code: Language): LanguageOption {
  return LANGUAGE_OPTIONS.find((option) => option.code === code) ?? LANGUAGE_OPTIONS[0];
}
