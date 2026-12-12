export type StoryHsl = { h: number; s: number; l: number };

const STORY_TEXT_LIGHT = "#ffffff";
const STORY_TEXT_DARK = "#0b0d12";

export function normalizeStoryHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(raw)) {
    return `#${raw
      .split("")
      .map((part) => part + part)
      .join("")
      .toLowerCase()}`;
  }
  if (/^[\da-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  return null;
}

export function hexToHsl(hex: string): StoryHsl | null {
  const normalized = normalizeStoryHex(hex);
  if (!normalized) return null;

  const red = Number.parseInt(normalized.slice(1, 3), 16) / 255;
  const green = Number.parseInt(normalized.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(normalized.slice(5, 7), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;

  let hue = 0;
  if (delta !== 0) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));

  return {
    h: Math.round(hue) % 360,
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
  };
}

export function hslToHex(hue: number, saturation: number, lightness: number): string {
  const normalizedHue = ((hue % 360) + 360) % 360;
  const normalizedSaturation = Math.min(100, Math.max(0, saturation)) / 100;
  const normalizedLightness = Math.min(100, Math.max(0, lightness)) / 100;
  const chroma = (1 - Math.abs(2 * normalizedLightness - 1)) * normalizedSaturation;
  const second = chroma * (1 - Math.abs(((normalizedHue / 60) % 2) - 1));
  const match = normalizedLightness - chroma / 2;

  let red = 0;
  let green = 0;
  let blue = 0;
  if (normalizedHue < 60) [red, green, blue] = [chroma, second, 0];
  else if (normalizedHue < 120) [red, green, blue] = [second, chroma, 0];
  else if (normalizedHue < 180) [red, green, blue] = [0, chroma, second];
  else if (normalizedHue < 240) [red, green, blue] = [0, second, chroma];
  else if (normalizedHue < 300) [red, green, blue] = [second, 0, chroma];
  else [red, green, blue] = [chroma, 0, second];

  const channel = (value: number) =>
    Math.round((value + match) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

function relativeLuminance(hex: string): number {
  const normalized = normalizeStoryHex(hex);
  if (!normalized) return 0;
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(normalized.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(first: number, second: number): number {
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function storyTextColor(
  background: string,
): typeof STORY_TEXT_LIGHT | typeof STORY_TEXT_DARK {
  if (!normalizeStoryHex(background)) return STORY_TEXT_LIGHT;
  const backgroundLuminance = relativeLuminance(background);
  const againstLight = contrast(backgroundLuminance, 1);
  const againstDark = contrast(backgroundLuminance, relativeLuminance(STORY_TEXT_DARK));
  return againstDark >= againstLight ? STORY_TEXT_DARK : STORY_TEXT_LIGHT;
}
