import { stripGifMetadata } from "./gif-bytes.ts";
import { type DetectedFormat, MetadataSanitizationError, type SanitizeOptions } from "./types.ts";

const ALLOWED_PNG_CHUNKS = new Set([
  "IHDR",
  "PLTE",
  "IDAT",
  "IEND",
  "tRNS",
  "gAMA",
  "cHRM",
  "sRGB",
  "iCCP",
  "sBIT",
  "bKGD",
  "pHYs",
  "sPLT",
  "acTL",
  "fcTL",
  "fdAT",
  "cICP",
  "mDCv",
  "cLLi",
]);

const ALLOWED_WEBP_CHUNKS = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"]);
const ICC_PROFILE = "ICC_PROFILE\0";
const ADOBE = "Adobe";

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new DOMException("Metadata sanitization cancelled", "AbortError");
  }
}

function u16be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function u32le(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

function startsWithAscii(bytes: Uint8Array, value: string): boolean {
  if (bytes.byteLength < value.length) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[index] !== value.charCodeAt(index)) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, value: string): boolean {
  if (offset + value.length > bytes.byteLength) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false;
  }
  return true;
}

function exifOrientation(payload: Uint8Array): number | null {
  if (!startsWithAscii(payload, "Exif\0\0")) return null;
  const tiff = payload.subarray(6);
  if (tiff.byteLength < 8) return null;
  const little = asciiAt(tiff, 0, "II");
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  try {
    if (view.getUint16(2, little) !== 42) return null;
    const directory = view.getUint32(4, little);
    if (directory + 2 > tiff.byteLength) return null;
    const count = view.getUint16(directory, little);
    const entries = directory + 2;
    for (let index = 0; index < count; index += 1) {
      const entry = entries + index * 12;
      if (entry + 12 > tiff.byteLength) break;
      if (view.getUint16(entry, little) === 274) {
        const orientation = view.getUint16(entry + 8, little);
        return orientation >= 1 && orientation <= 8 ? orientation : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function minimalExifApp1(orientation: number): Uint8Array {
  const tiff = new Uint8Array(26);
  const view = new DataView(tiff.buffer);
  tiff[0] = 0x49;
  tiff[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 1, true);
  view.setUint16(10, 274, true);
  view.setUint16(12, 3, true);
  view.setUint32(14, 1, true);
  view.setUint16(18, orientation, true);
  view.setUint32(22, 0, true);
  const payload = new Uint8Array(6 + tiff.byteLength);
  payload.set([0x45, 0x78, 0x69, 0x66, 0, 0]);
  payload.set(tiff, 6);
  const length = payload.byteLength + 2;
  const segment = new Uint8Array(payload.byteLength + 4);
  segment.set([0xff, 0xe1, length >> 8, length & 0xff]);
  segment.set(payload, 4);
  return segment;
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.byteLength + 2;
  const segment = new Uint8Array(payload.byteLength + 4);
  segment.set([0xff, marker, length >> 8, length & 0xff]);
  segment.set(payload, 4);
  return segment;
}

function stripJpeg(
  bytes: Uint8Array,
  options: SanitizeOptions & { keepOrientation?: boolean },
): Uint8Array {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new MetadataSanitizationError("unreadable", "jpeg");
  }
  const output: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  let orientation: number | null = null;
  let offset = 2;

  while (offset < bytes.byteLength) {
    checkAbort(options.signal);
    if (bytes[offset] !== 0xff) {
      throw new MetadataSanitizationError("invalid-container", "jpeg");
    }
    let markerOffset = offset;
    while (markerOffset < bytes.byteLength && bytes[markerOffset] === 0xff) markerOffset += 1;
    const marker = bytes[markerOffset];
    if (marker === undefined) throw new MetadataSanitizationError("invalid-container", "jpeg");

    if (marker === 0xd9) {
      output.push(new Uint8Array([0xff, 0xd9]));
      break;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      output.push(bytes.subarray(offset, markerOffset + 1));
      offset = markerOffset + 1;
      continue;
    }
    if (marker === 0xda) {
      const length = u16be(bytes, markerOffset + 1);
      const end = markerOffset + 1 + length;
      if (end > bytes.byteLength) throw new MetadataSanitizationError("invalid-container", "jpeg");
      output.push(bytes.subarray(offset));
      break;
    }

    const length = u16be(bytes, markerOffset + 1);
    const end = markerOffset + 1 + length;
    if (length < 2 || end > bytes.byteLength) {
      throw new MetadataSanitizationError("invalid-container", "jpeg");
    }
    const payload = bytes.subarray(markerOffset + 3, end);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    let keep = true;

    if (marker === 0xe1) {
      if (options.keepOrientation) {
        const found = exifOrientation(payload);
        if (found !== null) orientation = found;
      }
      keep = false;
    } else if (marker === 0xe2) {
      keep = startsWithAscii(payload, ICC_PROFILE);
    } else if (marker === 0xee) {
      keep = startsWithAscii(payload, ADOBE);
    } else if (isApp || marker === 0xfe) {
      keep = marker === 0xe0;
    }

    if (keep) output.push(jpegSegment(marker, payload));
    offset = end;
  }

  if (orientation !== null) output.splice(1, 0, minimalExifApp1(orientation));
  return join(output);
}

function stripPng(bytes: Uint8Array, options: SanitizeOptions): Uint8Array {
  if (bytes.byteLength < 8 || !startsWithAscii(bytes, "\x89PNG\r\n\x1a\n")) {
    throw new MetadataSanitizationError("unreadable", "png");
  }
  const output: Uint8Array[] = [bytes.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= bytes.byteLength) {
    checkAbort(options.signal);
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
    const length = view.getUint32(0, false);
    const end = offset + 12 + length;
    if (end > bytes.byteLength) throw new MetadataSanitizationError("invalid-container", "png");
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    );
    if (ALLOWED_PNG_CHUNKS.has(type)) output.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  return join(output);
}

function stripWebp(bytes: Uint8Array, options: SanitizeOptions): Uint8Array {
  if (bytes.byteLength < 12 || !asciiAt(bytes, 0, "RIFF") || !asciiAt(bytes, 8, "WEBP")) {
    throw new MetadataSanitizationError("unreadable", "webp");
  }
  const chunks: Uint8Array[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    checkAbort(options.signal);
    const fourcc = String.fromCharCode(
      bytes[offset] ?? 0,
      bytes[offset + 1] ?? 0,
      bytes[offset + 2] ?? 0,
      bytes[offset + 3] ?? 0,
    );
    const length = u32le(bytes, offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const end = dataEnd + (length % 2);
    if (end > bytes.byteLength) throw new MetadataSanitizationError("invalid-container", "webp");
    if (ALLOWED_WEBP_CHUNKS.has(fourcc)) {
      if (fourcc === "VP8X" && length >= 1) {
        const data = new Uint8Array(bytes.subarray(dataStart, dataEnd));
        data[0] = (data[0] ?? 0) & ~(0x08 | 0x04);
        chunks.push(
          join([
            asciiBytes(fourcc),
            le32(length),
            data,
            length % 2 ? new Uint8Array(1) : new Uint8Array(),
          ]),
        );
      } else {
        chunks.push(bytes.subarray(offset, end));
      }
    }
    offset = end;
  }
  const body = join([asciiBytes("WEBP"), ...chunks]);
  return join([asciiBytes("RIFF"), le32(body.byteLength), body]);
}

function stripSvg(bytes: Uint8Array, options: SanitizeOptions): Uint8Array {
  checkAbort(options.signal);
  const text = new TextDecoder("utf-8").decode(bytes);
  const cleaned = text
    .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata\s*>/gi, "")
    .replace(/<metadata\b[^>]*\/>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  return new TextEncoder().encode(cleaned);
}

export function stripImageMetadata(
  bytes: Uint8Array,
  format: Extract<DetectedFormat, "jpeg" | "png" | "webp" | "svg">,
  options: SanitizeOptions & { keepOrientation?: boolean } = {},
): Uint8Array {
  checkAbort(options.signal);
  if (format === "jpeg") return stripJpeg(bytes, options);
  if (format === "png") return stripPng(bytes, options);
  if (format === "webp") return stripWebp(bytes, options);
  return stripSvg(bytes, options);
}

export function canStripImageMetadata(format: DetectedFormat): boolean {
  return format === "jpeg" || format === "png" || format === "webp" || format === "svg";
}

function detectImageBytesFormat(bytes: Uint8Array): "jpeg" | "png" | "webp" | "gif" | "svg" | null {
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

export async function stripImageBlob(
  blob: Blob,
  options: SanitizeOptions & { keepOrientation?: boolean } = {},
): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const format = detectImageBytesFormat(bytes);
  if (!format) return blob;
  checkAbort(options.signal);
  const cleaned =
    format === "gif"
      ? stripGifMetadata(bytes, options)
      : stripImageMetadata(bytes, format, { ...options, keepOrientation: true });
  const type =
    blob.type ||
    (format === "gif"
      ? "image/gif"
      : format === "png"
        ? "image/png"
        : format === "webp"
          ? "image/webp"
          : format === "svg"
            ? "image/svg+xml"
            : "image/jpeg");
  return blob instanceof File
    ? new File([new Uint8Array(cleaned)], blob.name, { type })
    : new Blob([new Uint8Array(cleaned)], { type });
}

function asciiBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function le32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return bytes;
}

function join(parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}
