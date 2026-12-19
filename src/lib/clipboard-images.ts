import { localize } from "../i18n/index.ts";
import type { Language } from "./language.ts";

export const MAX_CLIPBOARD_IMAGES_DEFAULT = 10;
export const MAX_CLIPBOARD_IMAGE_BYTES = 25 * 1024 * 1024;

export const SUPPORTED_CLIPBOARD_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
]);

export const SUPPORTED_CLIPBOARD_IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
  "avif",
]);

const UNSUPPORTED_IMAGE_EXTENSIONS = new Set([
  "svg",
  "heic",
  "heif",
  "tif",
  "tiff",
  "ico",
  "cur",
  "raw",
  "cr2",
  "nef",
  "arw",
  "dng",
  "psd",
]);

const MIME_TO_EXT: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/avif": "avif",
};

const EXT_TO_MIME: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  avif: "image/avif",
};

const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
]);

export type ClipboardRejectionReason =
  | "unsupported-format"
  | "too-large"
  | "empty-file"
  | "non-image"
  | "limit-exceeded";

export interface RejectedClipboardItem {
  name: string;
  mimeType: string;
  size: number;
  reason: ClipboardRejectionReason;
}

export type ClipboardReasonHint =
  | "text-only"
  | "edit-message"
  | "story-text"
  | "story-reply"
  | "search"
  | "auth-code"
  | "avatar-hint";

export interface DataTransferItemLike {
  kind: string;
  type: string;
  getAsFile: () => File | null;
}

export interface DataTransferLike {
  items?: ArrayLike<DataTransferItemLike> | null;
  files?: ArrayLike<File> | null;
  types?: ArrayLike<string> | null;
  getData?: (format: string) => string;
}

export interface ExtractMediaOptions {
  maxCount?: number;
  existingCount?: number;
  maxFileBytes?: number;
  /** When true, rejects non-image files cleanly instead of silently ignoring them. */
  strictImagesOnly?: boolean;
  /** Offset used to disambiguate default names across repeated pastes. */
  nameSequenceStart?: number;
}

export interface DataTransferExtractionResult {
  images: File[];
  rejected: RejectedClipboardItem[];
  overflowCount: number;
  plainText: string;
  hasNonImageFiles: boolean;
  clipboardBlocked: boolean;
  hadMediaPayload: boolean;
}

function fileExtension(name: string): string {
  const match = name.match(/\.([^.\s/\\]+)$/);
  return match?.[1]?.toLowerCase() ?? "";
}

function normalizeMime(mime: string): string {
  const base = mime.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return base === "image/jpg" ? "image/jpeg" : base;
}

function normalizePastedFile(file: File, normalizedMime: string, index: number): File {
  const ext = MIME_TO_EXT[normalizedMime] ?? "png";
  const rawName = file.name.trim();
  const hasExt = Boolean(fileExtension(rawName));
  const finalName = !rawName
    ? `pasted-image-${index}.${ext}`
    : hasExt
      ? rawName
      : `${rawName}.${ext}`;
  if (file.type === normalizedMime && file.name === finalName) return file;
  return new File([file], finalName, {
    type: normalizedMime,
    lastModified: file.lastModified || Date.now(),
  });
}

function decodeHtmlDataUrlImage(
  html: string,
  maxFileBytes: number,
): {
  file?: File;
  rejected?: RejectedClipboardItem;
} {
  if (!html) return {};
  const match = html.match(/src=["'](data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+))["']/i);
  if (!match) return {};
  const mime = normalizeMime(match[2] ?? "");
  const base64 = (match[3] ?? "").replace(/\s+/g, "");
  if (!SUPPORTED_CLIPBOARD_IMAGE_MIMES.has(mime)) {
    return {
      rejected: {
        name: "pasted-image",
        mimeType: mime,
        size: 0,
        reason: "unsupported-format",
      },
    };
  }
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes === 0) {
    return {
      rejected: { name: "pasted-image", mimeType: mime, size: 0, reason: "empty-file" },
    };
  }
  if (estimatedBytes > maxFileBytes) {
    return {
      rejected: {
        name: "pasted-image",
        mimeType: mime,
        size: estimatedBytes,
        reason: "too-large",
      },
    };
  }
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (bytes.byteLength === 0) {
      return {
        rejected: { name: "pasted-image", mimeType: mime, size: 0, reason: "empty-file" },
      };
    }
    if (bytes.byteLength > maxFileBytes) {
      return {
        rejected: {
          name: "pasted-image",
          mimeType: mime,
          size: bytes.byteLength,
          reason: "too-large",
        },
      };
    }
    const ext = MIME_TO_EXT[mime] ?? "png";
    return {
      file: new File([bytes], `pasted-image-1.${ext}`, { type: mime }),
    };
  } catch {
    return {
      rejected: {
        name: "pasted-image",
        mimeType: mime,
        size: 0,
        reason: "unsupported-format",
      },
    };
  }
}

function collectDataTransferFiles(dataTransfer: DataTransferLike | null | undefined): {
  files: File[];
  clipboardBlocked: boolean;
} {
  const files: File[] = [];
  let clipboardBlocked = false;
  if (!dataTransfer) return { files, clipboardBlocked };

  // Prefer DataTransferItemList when available; DataTransfer.files exposes the same
  // underlying files with independent File timestamps in Chromium when constructed lazily.
  if (dataTransfer.items) {
    for (let i = 0; i < dataTransfer.items.length; i += 1) {
      const item = dataTransfer.items[i];
      if (item?.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) {
        files.push(file);
      } else if (item.type.toLowerCase().startsWith("image/")) {
        clipboardBlocked = true;
      }
    }
  }

  if (files.length === 0 && dataTransfer.files) {
    for (let i = 0; i < dataTransfer.files.length; i += 1) {
      const file = dataTransfer.files[i];
      if (file) files.push(file);
    }
  }

  return { files, clipboardBlocked };
}

export function getDataTransferFiles(dataTransfer: DataTransferLike | null | undefined): File[] {
  return collectDataTransferFiles(dataTransfer).files;
}

export function extractDataTransferMedia(
  dataTransfer: DataTransferLike | null | undefined,
  options: ExtractMediaOptions = {},
): DataTransferExtractionResult {
  const maxCount = options.maxCount ?? MAX_CLIPBOARD_IMAGES_DEFAULT;
  const existingCount = options.existingCount ?? 0;
  const maxFileBytes = options.maxFileBytes ?? MAX_CLIPBOARD_IMAGE_BYTES;
  const strictImagesOnly = options.strictImagesOnly ?? true;
  const sequenceStart = options.nameSequenceStart ?? existingCount + 1;

  if (!dataTransfer) {
    return {
      images: [],
      rejected: [],
      overflowCount: 0,
      plainText: "",
      hasNonImageFiles: false,
      clipboardBlocked: false,
      hadMediaPayload: false,
    };
  }

  let plainText = "";
  let html = "";
  try {
    plainText = dataTransfer.getData?.("text/plain") ?? "";
  } catch {
    plainText = "";
  }
  try {
    html = dataTransfer.getData?.("text/html") ?? "";
  } catch {
    html = "";
  }

  const { files: rawFiles, clipboardBlocked } = collectDataTransferFiles(dataTransfer);

  const candidateImages: File[] = [];
  const rejected: RejectedClipboardItem[] = [];
  let hasNonImageFiles = false;

  for (let i = 0; i < rawFiles.length; i += 1) {
    const file = rawFiles[i];
    if (!file) continue;
    const rawMime = normalizeMime(file.type);
    const ext = fileExtension(file.name);
    const isGenericMime =
      !rawMime || rawMime === "application/octet-stream" || rawMime === "binary/octet-stream";

    const resolvedMime = isGenericMime
      ? Object.hasOwn(EXT_TO_MIME, ext)
        ? (EXT_TO_MIME[ext] ?? "")
        : ""
      : rawMime;

    const looksLikeUnsupportedImage =
      (rawMime.startsWith("image/") && !SUPPORTED_CLIPBOARD_IMAGE_MIMES.has(rawMime)) ||
      (isGenericMime && UNSUPPORTED_IMAGE_EXTENSIONS.has(ext));

    if (looksLikeUnsupportedImage) {
      rejected.push({
        name: file.name || "image",
        mimeType: rawMime || ext || "image/unknown",
        size: file.size,
        reason: "unsupported-format",
      });
      continue;
    }

    if (!SUPPORTED_CLIPBOARD_IMAGE_MIMES.has(resolvedMime)) {
      hasNonImageFiles = true;
      if (strictImagesOnly) {
        rejected.push({
          name: file.name || "file",
          mimeType: rawMime || "application/octet-stream",
          size: file.size,
          reason: "non-image",
        });
      }
      continue;
    }

    if (file.size <= 0) {
      rejected.push({
        name: file.name || "image",
        mimeType: resolvedMime,
        size: 0,
        reason: "empty-file",
      });
      continue;
    }

    if (file.size > maxFileBytes) {
      rejected.push({
        name: file.name || "image",
        mimeType: resolvedMime,
        size: file.size,
        reason: "too-large",
      });
      continue;
    }

    candidateImages.push(
      normalizePastedFile(file, resolvedMime, sequenceStart + candidateImages.length),
    );
  }

  // Fallback for rich-text clipboard payloads that embed a single base64 data URI without file items.
  if (rawFiles.length === 0 && !plainText && html) {
    const fallback = decodeHtmlDataUrlImage(html, maxFileBytes);
    if (fallback.file) candidateImages.push(fallback.file);
    else if (fallback.rejected) rejected.push(fallback.rejected);
  }

  const remainingSlots = Math.max(0, maxCount - existingCount);
  const images = candidateImages.slice(0, remainingSlots);
  const overflowCount = Math.max(0, candidateImages.length - images.length);
  for (let i = images.length; i < candidateImages.length; i += 1) {
    const skipped = candidateImages[i];
    if (!skipped) continue;
    rejected.push({
      name: skipped.name,
      mimeType: skipped.type,
      size: skipped.size,
      reason: "limit-exceeded",
    });
  }

  const hadMediaPayload =
    images.length > 0 || rejected.length > 0 || hasNonImageFiles || clipboardBlocked;

  return {
    images,
    rejected,
    overflowCount,
    plainText,
    hasNonImageFiles,
    clipboardBlocked,
    hadMediaPayload,
  };
}

export function isTextInputElement(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof target !== "object") return null;
  const el = target as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  if (tag === "TEXTAREA") return el;
  if (tag === "INPUT") {
    const input = el as HTMLInputElement;
    const type = (input.type ?? "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(type) ? input : null;
  }
  if (el.isContentEditable) return el;
  return null;
}

export function isEditableInputDisabled(el: HTMLElement): boolean {
  if ("disabled" in el && (el as HTMLInputElement | HTMLTextAreaElement).disabled) {
    return true;
  }
  if ("readOnly" in el && (el as HTMLInputElement | HTMLTextAreaElement).readOnly) {
    return true;
  }
  return el.getAttribute("aria-disabled") === "true";
}

export function formatClipboardFeedback(
  result: DataTransferExtractionResult,
  language: Language,
  options?: {
    maxCount?: number;
    maxFileBytes?: number;
    singleImageMode?: boolean;
  },
): string {
  const t = (en: string, es: string, params?: Record<string, string | number>) =>
    localize(language, en, es, params);
  const maxCount = options?.maxCount ?? MAX_CLIPBOARD_IMAGES_DEFAULT;
  const maxMb = Math.round((options?.maxFileBytes ?? MAX_CLIPBOARD_IMAGE_BYTES) / (1024 * 1024));

  if (result.clipboardBlocked && result.images.length === 0) {
    return t(
      "Clipboard image access was blocked by the browser. Try Ctrl+V / Cmd+V or the Attach button.",
      "El navegador bloqueó el acceso a la imagen del portapapeles. Usa Ctrl+V / Cmd+V o el botón Adjuntar.",
    );
  }

  const reasons = new Set(result.rejected.map((r) => r.reason));
  const parts: string[] = [];

  if (reasons.has("too-large")) {
    parts.push(
      t(
        "Some images exceed the {max} MB size limit.",
        "Algunas imágenes superan el límite de {max} MB.",
        {
          max: maxMb,
        },
      ),
    );
  }
  if (reasons.has("unsupported-format")) {
    parts.push(
      t(
        "Unsupported image format (use PNG, JPG, WebP, GIF, BMP, or AVIF).",
        "Formato de imagen no compatible (usa PNG, JPG, WebP, GIF, BMP o AVIF).",
      ),
    );
  }
  if (reasons.has("empty-file")) {
    parts.push(t("The clipboard image was empty.", "La imagen del portapapeles estaba vacía."));
  }
  if (reasons.has("non-image") && result.images.length === 0 && !result.plainText) {
    parts.push(
      t(
        "Only images can be pasted here. Use Attach for other files.",
        "Solo se pueden pegar imágenes aquí. Usa Adjuntar para otros archivos.",
      ),
    );
  }
  if (result.overflowCount > 0) {
    if (options?.singleImageMode) {
      parts.push(
        t(
          "Only one image can be attached here; loaded the first image.",
          "Solo se puede adjuntar una imagen a la vez; se usó la primera.",
        ),
      );
    } else if (result.images.length > 0) {
      parts.push(
        t(
          "Up to {max} images at once. Added {added}; skipped {skipped}.",
          "Máximo {max} imágenes a la vez. Se añadieron {added} y se omitieron {skipped}.",
          { max: maxCount, added: result.images.length, skipped: result.overflowCount },
        ),
      );
    } else {
      parts.push(
        t(
          "Image limit reached ({max} max). Remove an image to add more.",
          "Ya alcanzaste el límite de {max} imágenes. Quita una para añadir más.",
          { max: maxCount },
        ),
      );
    }
  }

  return parts.join(" ");
}

export function formatTextOnlyPasteNotice(
  reason: ClipboardReasonHint,
  mixedText: boolean,
  language: Language,
): string {
  const t = (en: string, es: string) => localize(language, en, es);
  if (mixedText) {
    switch (reason) {
      case "edit-message":
        return t(
          "Pasted text only — message editing doesn't support images.",
          "Se pegó el texto. Al editar mensajes no se pueden adjuntar imágenes.",
        );
      case "story-text":
        return t(
          "Pasted text only — text stories don't support images; switch to Camera or Gallery.",
          "Se pegó el texto. Las historias de texto no admiten imágenes; cambia a Cámara o Galería.",
        );
      case "story-reply":
        return t(
          "Pasted text only — story replies only support text.",
          "Se pegó el texto. Las respuestas a historias solo admiten texto.",
        );
      case "search":
        return t(
          "Pasted text only — search fields don't support images.",
          "Se pegó el texto. Los campos de búsqueda no admiten imágenes.",
        );
      case "auth-code":
        return t(
          "Only code digits are accepted here; images aren't supported.",
          "Solo se aceptan dígitos del código; las imágenes no son compatibles.",
        );
      case "avatar-hint":
        return t(
          "Pasted text only — use Change photo to upload an image.",
          "Se pegó el texto. Usa Cambiar foto para subir una imagen.",
        );
      default:
        return t(
          "Pasted text only — this field doesn't support images.",
          "Se pegó solo el texto; este campo no admite imágenes.",
        );
    }
  }

  switch (reason) {
    case "edit-message":
      return t(
        "Message editing only supports text, not images.",
        "Al editar un mensaje solo se puede pegar texto, no imágenes.",
      );
    case "story-text":
      return t(
        "Text stories only support text. Switch to Camera or Gallery to paste an image.",
        "Las historias de texto solo admiten texto. Cambia a Cámara o Galería para pegar una imagen.",
      );
    case "story-reply":
      return t(
        "Story replies only support text, not images.",
        "Las respuestas a historias solo admiten texto, no imágenes.",
      );
    case "search":
      return t("Search fields only support text.", "Los campos de búsqueda solo admiten texto.");
    case "auth-code":
      return t(
        "This field only accepts a numeric code, not images.",
        "Este campo solo acepta un código numérico, no imágenes.",
      );
    case "avatar-hint":
      return t(
        "This text field doesn't accept images. Use Change photo to add a photo.",
        "Este campo de texto no admite imágenes. Usa Cambiar foto para añadir una imagen.",
      );
    default:
      return t(
        "This field only accepts text, not images.",
        "Este campo solo admite texto, no imágenes.",
      );
  }
}
