import { AVATAR_GRADIENTS, getCSSGradient } from "@/lib/avatar";
import { normalizeStoryHex } from "./storyColorMath";
export {
  hexToHsl,
  hslToHex,
  normalizeStoryHex,
  storyTextColor,
  type StoryHsl,
} from "./storyColorMath";
export const STORY_COLORS = AVATAR_GRADIENTS.slice(0, 8).map(getCSSGradient);
export function safeStoryColor(value: string | null) {
  const normalized = value ? normalizeStoryHex(value) : null;
  if (normalized) return normalized;
  return value && STORY_COLORS.includes(value) ? value : STORY_COLORS[0];
}
