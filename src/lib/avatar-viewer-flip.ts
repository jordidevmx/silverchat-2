export type AvatarViewerRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function round(value: number): number {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function scale(from: number, to: number): number {
  if (to === 0) return 1;
  return round(from / to);
}

/**
 * Inverse FLIP transform: place an element already laid out at `to` over the
 * `from` rectangle. The caller then animates the transform to identity.
 */
export function computeFlipTransform(from: AvatarViewerRect, to: AvatarViewerRect): string {
  const fromX = from.x + from.width / 2;
  const fromY = from.y + from.height / 2;
  const toX = to.x + to.width / 2;
  const toY = to.y + to.height / 2;
  const x = round(fromX - toX);
  const y = round(fromY - toY);
  return `translate(${x}px, ${y}px) scale(${scale(from.width, to.width)}, ${scale(
    from.height,
    to.height,
  )})`;
}

/** Border radius, in the element's own coordinate space, that reads as a circle after scaling. */
export function circleRadius(rect: AvatarViewerRect): number {
  return round(Math.max(0, Math.min(rect.width, rect.height) / 2));
}
