export type UploadKind = "image" | "video" | "audio" | "document" | "text" | "unknown";

export type DetectedFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "bmp"
  | "tiff"
  | "avif"
  | "heic"
  | "svg"
  | "mp4"
  | "mov"
  | "webm"
  | "mkv"
  | "ogg"
  | "mp3"
  | "wav"
  | "flac"
  | "adts"
  | "mpeg-ts"
  | "pdf"
  | "docx"
  | "xlsx"
  | "pptx"
  | "docm"
  | "xlsm"
  | "pptm"
  | "odt"
  | "ods"
  | "odp"
  | "text"
  | "unknown";

export interface SanitizeOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface SanitizerWarning {
  code: string;
  detail?: string;
}

export interface SanitizedFile {
  file: File;
  format: DetectedFormat;
  kind: UploadKind;
  durationSeconds?: number;
  warnings: SanitizerWarning[];
}

export type MetadataUnsupportedCode =
  | "unsupported-format"
  | "archive"
  | "legacy-office"
  | "encrypted"
  | "signed"
  | "subtitles"
  | "too-large";

export class MetadataUnsupportedError extends Error {
  readonly code: MetadataUnsupportedCode;
  readonly format?: DetectedFormat;

  constructor(code: MetadataUnsupportedCode, format?: DetectedFormat, message?: string) {
    super(message ?? `Upload metadata cannot be removed (${code}${format ? `: ${format}` : ""})`);
    this.name = "MetadataUnsupportedError";
    this.code = code;
    this.format = format;
  }
}

export type MetadataSanitizationCode =
  | "unreadable"
  | "corrupt"
  | "invalid-container"
  | "codec-not-copyable"
  | "no-output-format"
  | "timeout"
  | "out-of-memory"
  | "worker"
  | "unknown";

export class MetadataSanitizationError extends Error {
  readonly code: MetadataSanitizationCode;
  readonly format?: DetectedFormat;

  constructor(code: MetadataSanitizationCode, format?: DetectedFormat, cause?: unknown) {
    super(
      `Upload metadata sanitization failed (${code}${format ? `: ${format}` : ""})`,
      cause === undefined ? undefined : { cause },
    );
    this.name = "MetadataSanitizationError";
    this.code = code;
    this.format = format;
  }
}

export class MetadataAbortError extends Error {
  constructor() {
    super("Upload metadata sanitization was cancelled");
    this.name = "MetadataAbortError";
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof MetadataAbortError ||
    (error instanceof DOMException && error.name === "AbortError")
  );
}
