import { defaultEmojiDataResolver, type EmojiPicker } from "frimousse";
import { localize } from "../../../i18n/index.ts";
import { matchLanguageTag } from "../../../lib/language-registry.ts";

export const resolveEmojiData: NonNullable<
  React.ComponentProps<typeof EmojiPicker.Root>["resolveEmojiData"]
> = async (locale, options) => {
  const language = matchLanguageTag(locale) ?? "en";
  try {
    return await defaultEmojiDataResolver(locale, {
      ...options,
      signal: AbortSignal.any([
        ...(options.signal ? [options.signal] : []),
        AbortSignal.timeout(8000),
      ]),
    });
  } catch {
    // Keep the picker usable when the emoji CDN is unavailable or offline.
    return {
      locale,
      emojis: [
        ["😀", localize(language, "Smile", "Sonrisa")],
        ["❤️", localize(language, "Heart", "Corazón")],
        ["👍", localize(language, "Thumbs up", "Pulgar arriba")],
        ["🎉", localize(language, "Celebrate", "Celebración")],
        ["☕", localize(language, "Coffee", "Café")],
      ].map(([emoji, label]) => ({
        emoji: emoji ?? "",
        label: label ?? "",
        tags: [],
        version: 1,
        category: 0,
      })),
      categories: [{ index: 0, label: localize(language, "Emoji", "Emojis") }],
      skinTones: {
        light: localize(language, "Light", "Claro"),
        "medium-light": localize(language, "Medium light", "Claro medio"),
        medium: localize(language, "Medium", "Medio"),
        "medium-dark": localize(language, "Medium dark", "Oscuro medio"),
        dark: localize(language, "Dark", "Oscuro"),
      },
    };
  }
};
