import { stripGifMetadata } from "./gif-bytes.ts";
import { stripImageMetadata } from "./image-bytes.ts";
import {
  type DetectedFormat,
  MetadataAbortError,
  MetadataSanitizationError,
  MetadataUnsupportedError,
  type SanitizedFile,
  type SanitizeOptions,
  type SanitizerWarning,
} from "./types.ts";

const MAX_OFFICE_BYTES = 25 * 1024 * 1024;

const OFFICE_MIME: Partial<Record<DetectedFormat, string>> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docm: "application/vnd.ms-word.document.macroEnabled.12",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  pptm: "application/vnd.ms-powerpoint.presentation.macroEnabled.12",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
};

const ODF_MINIMAL_META =
  '<?xml version="1.0" encoding="UTF-8"?><office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.3"><office:meta/></office:document-meta>';

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new MetadataAbortError();
}

function asciiAt(bytes: Uint8Array, offset: number, value: string): boolean {
  if (offset + value.length > bytes.byteLength) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false;
  }
  return true;
}

function imageFormat(bytes: Uint8Array): "jpeg" | "png" | "webp" | "gif" | "svg" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP")) return "webp";
  if (asciiAt(bytes, 0, "GIF87a") || asciiAt(bytes, 0, "GIF89a")) return "gif";
  const head = new TextDecoder("utf-8").decode(bytes.subarray(0, Math.min(512, bytes.byteLength)));
  if (/<svg[\s>]/i.test(head)) return "svg";
  return null;
}

function stripEmbeddedImage(
  name: string,
  bytes: Uint8Array,
  warnings: SanitizerWarning[],
): Uint8Array {
  const format = imageFormat(bytes);
  if (!format) {
    warnings.push({ code: "embedded-image-unsupported", detail: name });
    return bytes;
  }
  try {
    if (format === "gif") return stripGifMetadata(bytes);
    return stripImageMetadata(bytes, format, { keepOrientation: true });
  } catch {
    warnings.push({ code: "embedded-image-unreadable", detail: name });
    return bytes;
  }
}

function normalizeTarget(value: string): string {
  return value.replace(/^\/+/, "").toLowerCase();
}

function attribute(element: string, name: string): string | null {
  const match = element.match(new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return match?.[1] ?? match?.[2] ?? null;
}

function removeRelationshipElements(xml: string): string {
  return xml.replace(/<Relationship\b[^>]*\/>/g, (element) => {
    const target = attribute(element, "Target");
    return target && normalizeTarget(target).startsWith("docprops/") ? "" : element;
  });
}

function removeOverrideElements(xml: string): string {
  return xml.replace(/<Override\b[^>]*\/>/g, (element) => {
    const part = attribute(element, "PartName");
    return part && normalizeTarget(part).startsWith("docprops/") ? "" : element;
  });
}

function stripRsid(xml: string): string {
  return xml
    .replace(/\s+w:rsid[A-Za-z0-9]*\s*=\s*(?:"[^"]*"|'[^']*')/g, "")
    .replace(/<w:rsid(?:Root)?\b[^>]*\/>/g, "");
}

function sanitizeOoxml(
  files: Record<string, Uint8Array>,
  format: DetectedFormat,
  warnings: SanitizerWarning[],
  signal: AbortSignal | undefined,
): void {
  if (Object.keys(files).some((name) => name.startsWith("_xmlsignatures/"))) {
    throw new MetadataUnsupportedError("signed", format);
  }
  const contentTypes = files["[Content_Types].xml"];
  const relationships = files["_rels/.rels"];
  if (!contentTypes || !relationships) {
    throw new MetadataSanitizationError("corrupt", format);
  }

  for (const name of Object.keys(files)) {
    if (name === "docProps" || name.startsWith("docProps/")) delete files[name];
  }
  const cleanedRelationships = removeRelationshipElements(
    new TextDecoder("utf-8").decode(relationships),
  );
  if (/docprops/i.test(cleanedRelationships)) {
    throw new MetadataSanitizationError("corrupt", format);
  }
  files["_rels/.rels"] = new TextEncoder().encode(cleanedRelationships);
  files["[Content_Types].xml"] = new TextEncoder().encode(
    removeOverrideElements(new TextDecoder("utf-8").decode(contentTypes)),
  );

  for (const [name, bytes] of Object.entries(files)) {
    checkAbort(signal);
    if (name.startsWith("word/") && name.endsWith(".xml")) {
      files[name] = new TextEncoder().encode(stripRsid(new TextDecoder("utf-8").decode(bytes)));
    }
    if (
      name.startsWith("word/media/") ||
      name.startsWith("xl/media/") ||
      name.startsWith("ppt/media/")
    ) {
      files[name] = stripEmbeddedImage(name, bytes, warnings);
    }
  }
}

function sanitizeOdf(
  files: Record<string, Uint8Array>,
  format: DetectedFormat,
  warnings: SanitizerWarning[],
  signal: AbortSignal | undefined,
): void {
  if (!files.mimetype || !files["content.xml"]) {
    throw new MetadataSanitizationError("corrupt", format);
  }
  if (Object.keys(files).some((name) => name.startsWith("META-INF/documentsignatures"))) {
    throw new MetadataUnsupportedError("signed", format);
  }
  const manifestBytes = files["META-INF/manifest.xml"];
  if (
    manifestBytes &&
    /manifest:encryption-data/i.test(new TextDecoder("utf-8").decode(manifestBytes))
  ) {
    throw new MetadataUnsupportedError("encrypted", format);
  }
  delete files["meta.xml"];
  files["meta.xml"] = new TextEncoder().encode(ODF_MINIMAL_META);

  for (const name of Object.keys(files)) {
    if (name.startsWith("Thumbnails/")) delete files[name];
  }
  checkAbort(signal);
  const manifest = files["META-INF/manifest.xml"];
  if (manifest) {
    const cleaned = new TextDecoder("utf-8")
      .decode(manifest)
      .replace(/<manifest:file-entry\b[^>]*\/>/g, (element) => {
        const path = attribute(element, "manifest:full-path") ?? attribute(element, "full-path");
        return path?.startsWith("Thumbnails/") ? "" : element;
      });
    files["META-INF/manifest.xml"] = new TextEncoder().encode(cleaned);
  }
  for (const [name, bytes] of Object.entries(files)) {
    checkAbort(signal);
    if (name.startsWith("Pictures/")) {
      files[name] = stripEmbeddedImage(name, bytes, warnings);
    }
  }
}

export async function sanitizeOfficeFile(
  file: File,
  format: Extract<
    DetectedFormat,
    "docx" | "xlsx" | "pptx" | "docm" | "xlsm" | "pptm" | "odt" | "ods" | "odp"
  >,
  options: SanitizeOptions = {},
): Promise<SanitizedFile> {
  checkAbort(options.signal);
  if (file.size > MAX_OFFICE_BYTES) {
    throw new MetadataUnsupportedError("too-large", format);
  }
  const { unzipSync, zipSync } = await import("fflate");
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    throw new MetadataSanitizationError("corrupt", format, error);
  }
  const warnings: SanitizerWarning[] = [];
  const isOdf = format === "odt" || format === "ods" || format === "odp";
  if (isOdf) sanitizeOdf(files, format, warnings, options.signal);
  else sanitizeOoxml(files, format, warnings, options.signal);
  checkAbort(options.signal);

  const ordered: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  if (isOdf) {
    const mimetype = files.mimetype;
    if (!mimetype) throw new MetadataSanitizationError("corrupt", format);
    ordered.mimetype = [mimetype, { level: 0 }];
  }
  for (const [name, bytes] of Object.entries(files)) {
    if (isOdf && name === "mimetype") continue;
    ordered[name] = bytes;
  }
  let output: Uint8Array;
  try {
    output = zipSync(ordered, { level: 6 });
  } catch (error) {
    throw new MetadataSanitizationError("corrupt", format, error);
  }
  checkAbort(options.signal);
  const name = file.name || `document.${format}`;
  return {
    file: new File([new Uint8Array(output)], name, {
      type: OFFICE_MIME[format] ?? file.type,
    }),
    format,
    kind: "document",
    warnings,
  };
}
