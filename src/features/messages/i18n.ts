import { useI18n } from "@/app/providers/i18n-provider";
import { localize, type TranslationParams } from "@/i18n";
import { type ConversationMessageKey, formatConversationText } from "./lib/conversationStrings";

export function useMessageText() {
  const { language } = useI18n();
  return {
    language,
    say: (en: string, es: string, params?: TranslationParams) => localize(language, en, es, params),
    t: (key: ConversationMessageKey, params?: Record<string, string>) =>
      formatConversationText(language, key, params),
  };
}
