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
