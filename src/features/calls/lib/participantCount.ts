// Plural-aware participant counts. English and Spanish differ only in the
// word, but Intl.PluralRules keeps this correct if another language is added.
import type { Language } from "../../../lib/language.ts";

export function formatParticipantCount(count: number, language: Language): string {
  const value = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const plural = new Intl.PluralRules(language).select(value) === "one" ? "one" : "other";
  if (language === "es") {
    return plural === "one" ? "1 participante" : `${value} participantes`;
  }
  return plural === "one" ? "1 participant" : `${value} participants`;
}
