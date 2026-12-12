export const MEDIA_CAPTION_MAX_LENGTH = 500;
export const FILE_CAPTION_MAX_LENGTH = 200;

export type AttachmentCaptionKind = "image" | "video" | "audio" | "file";

/**
 * The review dialog applies the caption to the first attachment in send order.
 * Media items accept 500 characters; files accept 200.
 */
export function captionMaxLengthFor(kind: AttachmentCaptionKind | undefined): number {
  return kind === "file" || kind === undefined ? FILE_CAPTION_MAX_LENGTH : MEDIA_CAPTION_MAX_LENGTH;
}

/** Keeps an existing caption within a limit that shrank after the first item changed. */
export function clampCaption(value: string, maxLength: number): string {
  const clamped = value.slice(0, maxLength);
  // A cut at the limit can land between the halves of a surrogate pair.
  return /[\uD800-\uDBFF]$/.test(clamped) ? clamped.slice(0, -1) : clamped;
}
