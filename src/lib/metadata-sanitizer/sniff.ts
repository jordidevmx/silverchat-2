import { type DetectedFormat, MetadataUnsupportedError, type UploadKind } from "./types.ts";

const JPEG = [0xff, 0xd8, 0xff] as const;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const EBML = [0x1a, 0x45, 0xdf, 0xa3] as const;

const TEXT_MIMES = new Set([
  "application/json",
  "application/ld+json",
  "application/xml",
  "application/xhtml+xml",
  "application/javascript",
  "application/x-javascript",
  "application/ecmascript",
  "application/x-yaml",
  "application/yaml",
  "application/sql",
  "application/graphql",
]);

const TEXT_EXTENSIONS = new Set([
  "txt",
  "csv",
  "md",
  "markdown",
  "json",
  "jsonl",
  "xml",
  "html",
  "htm",
  "css",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "yaml",
  "yml",
  "toml",
  "ini",
  "log",
  "sql",
  "sh",
  "bash",
  "ps1",
  "py",
  "rb",
  "go",
  "rs",
  "java",
  "kt",
  "c",
  "h",
  "cpp",
  "hpp",
  "cs",
  "php",
  "swift",
]);

const SUPPORTED_FORMATS = new Set<DetectedFormat>([
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "tiff",
  "avif",
  "heic",
  "svg",
  "mp4",
  "mov",
  "webm",
  "mkv",
  "ogg",
  "mp3",
  "wav",
  "flac",
  "adts",
  "mpeg-ts",
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "docm",
  "xlsm",
  "pptm",
  "odt",
  "ods",
  "odp",
  "text",
]);

const IMAGE_FORMATS = new Set<DetectedFormat>([
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "tiff",
  "avif",
  "heic",
  "svg",
]);

const VIDEO_FORMATS = new Set<DetectedFormat>(["mp4", "mov", "webm", "mkv", "mpeg-ts"]);
const AUDIO_FORMATS = new Set<DetectedFormat>(["ogg", "mp3", "wav", "flac", "adts"]);
const DOCUMENT_FORMATS = new Set<DetectedFormat>([
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "docm",
  "xlsm",
  "pptm",
  "odt",
  "ods",
  "odp",
]);

export function kindForFormat(format: DetectedFormat): UploadKind {
  if (IMAGE_FORMATS.has(format)) return "image";
  if (VIDEO_FORMATS.has(format)) return "video";
  if (AUDIO_FORMATS.has(format)) return "audio";
  if (DOCUMENT_FORMATS.has(format)) return "document";
  if (format === "text") return "text";
  return "unknown";
}

export function assertSupportedForUpload(format: DetectedFormat): void {
  if (!SUPPORTED_FORMATS.has(format)) {
    throw new MetadataUnsupportedError("unsupported-format", format);
  }
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.byteLength < prefix.length) return false;
  return prefix.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

async function readPrefix(file: Blob, length: number): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, Math.min(length, file.size)).arrayBuffer());
}

function fileName(file: Blob): string {
  return file instanceof File ? file.name : "";
}

function normalizedMime(file: Blob): string {
  return (file.type || "").split(";", 1)[0]?.trim().toLowerCase() ?? "";
}

function extensionOf(name: string): string {
  return name.includes(".") ? (name.split(".").at(-1)?.toLowerCase() ?? "") : "";
}

function ftypBrand(head: Uint8Array): string | null {
  if (head.byteLength < 12) return null;
  if (ascii(head, 4, 4) !== "ftyp") return null;
  return ascii(head, 8, 4);
}

function classifyFtyp(brand: string | null): DetectedFormat | null {
  if (!brand) return null;
  if (brand === "qt  ") return "mov";
  if (brand === "avif" || brand === "avis") return "avif";
  if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) return "heic";
  if (["3gp4", "3gp5", "3gp6", "3gp7", "3ge6", "3ge7", "3gg6", "3gp8", "3gp9"].includes(brand)) {
    return "unknown";
  }
  return "mp4";
}

function classifyEbml(head: Uint8Array): DetectedFormat {
  const text = ascii(head, 0, Math.min(head.byteLength, 64));
  return text.includes("matroska") ? "mkv" : "webm";
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function findEndOfCentralDirectory(tail: Uint8Array): number {
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let index = tail.byteLength - 22; index >= 0; index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) return index;
  }
  return -1;
}

function parseCentralDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries: ZipEntry[] = [];
  let offset = 0;
  while (offset + 46 <= bytes.byteLength && view.getUint32(offset, true) === 0x02014b50) {
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.push({ name, method, compressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function readZipEntry(file: Blob, entry: ZipEntry): Promise<Uint8Array> {
  const head = new Uint8Array(
    await file.slice(entry.localOffset, entry.localOffset + 30).arrayBuffer(),
  );
  if (head.byteLength < 30) return new Uint8Array();
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const nameLength = view.getUint16(26, true);
  const extraLength = view.getUint16(28, true);
  const start = entry.localOffset + 30 + nameLength + extraLength;
  return new Uint8Array(await file.slice(start, start + entry.compressedSize).arrayBuffer());
}

async function detectZipFormat(file: Blob): Promise<DetectedFormat> {
  const tailLength = Math.min(file.size, 65_557);
  if (tailLength < 22) return "unknown";
  const tail = new Uint8Array(await file.slice(file.size - tailLength, file.size).arrayBuffer());
  const eocd = findEndOfCentralDirectory(tail);
  if (eocd < 0) return "unknown";
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const entryCount = view.getUint16(eocd + 10, true);
  const directorySize = view.getUint32(eocd + 12, true);
  const directoryOffset = view.getUint32(eocd + 16, true);
  if (entryCount === 0xffff || directoryOffset === 0xffffffff || directorySize === 0xffffffff) {
    return "unknown";
  }
  const directory = new Uint8Array(
    await file.slice(directoryOffset, directoryOffset + directorySize).arrayBuffer(),
  );
  const entries = parseCentralDirectory(directory);
  const names = new Set(entries.map((entry) => entry.name));

  if (names.has("word/document.xml")) {
    return names.has("word/vbaProject.bin") ? "docm" : "docx";
  }
  if (names.has("xl/workbook.xml")) {
    return names.has("xl/vbaProject.bin") ? "xlsm" : "xlsx";
  }
  if (names.has("ppt/presentation.xml")) {
    return names.has("ppt/vbaProject.bin") ? "pptm" : "pptx";
  }

  const mimetypeEntry = entries.find((entry) => entry.name === "mimetype");
  if (mimetypeEntry) {
    const mimetype = new TextDecoder().decode(await readZipEntry(file, mimetypeEntry));
    if (mimetype.startsWith("application/vnd.oasis.opendocument.text")) return "odt";
    if (mimetype.startsWith("application/vnd.oasis.opendocument.spreadsheet")) return "ods";
    if (mimetype.startsWith("application/vnd.oasis.opendocument.presentation")) return "odp";
    if (mimetype.startsWith("application/epub+zip")) return "unknown";
  }
  if (names.has("content.xml") && names.has("META-INF/manifest.xml")) {
    const extension = extensionOf(fileName(file));
    if (extension === "odt" || extension === "ods" || extension === "odp") return extension;
    return "odt";
  }
  return "unknown";
}

function printableRatio(text: string): number {
  if (!text) return 0;
  let printable = 0;
  let total = 0;
  for (const character of text) {
    total += 1;
    const code = character.codePointAt(0) ?? 0;
    if (character === "\t" || character === "\n" || character === "\r") printable += 1;
    else if (code >= 0x20 && code !== 0x7f) printable += 1;
  }
  return total === 0 ? 0 : printable / total;
}

async function isTextLike(file: Blob): Promise<boolean> {
  const mime = normalizedMime(file);
  const extension = extensionOf(fileName(file));
  const allowlisted =
    mime.startsWith("text/") || TEXT_MIMES.has(mime) || TEXT_EXTENSIONS.has(extension);
  if (!allowlisted) return false;
  const bytes = await readPrefix(file, 8192);
  if (bytes.byteLength === 0) return true;
  if (bytes.includes(0)) return false;

  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const replacementCount = [...utf8].filter((character) => character === "\uFFFD").length;
  if (replacementCount <= 1 && printableRatio(utf8) >= 0.85) return true;

  const legacy = new TextDecoder("windows-1252").decode(bytes);
  return printableRatio(legacy) >= 0.9;
}

function looksLikeSvg(head: Uint8Array, file: Blob): boolean {
  if (normalizedMime(file) !== "image/svg+xml" && extensionOf(fileName(file)) !== "svg") {
    return false;
  }
  const text = new TextDecoder("utf-8").decode(head);
  return /<svg[\s>]/i.test(text);
}

async function looksLikeMpegTs(file: Blob): Promise<boolean> {
  const bytes = await readPrefix(file, 377);
  if (bytes[0] !== 0x47) return false;
  return bytes.byteLength < 188 || bytes[188] === 0x47 || bytes[376] === 0x47;
}

export async function detectUploadFormat(file: Blob): Promise<DetectedFormat> {
  if (file.size === 0) return "unknown";
  const head = await readPrefix(file, 64);

  if (startsWith(head, JPEG)) return "jpeg";
  if (startsWith(head, PNG)) return "png";
  if (startsWith(head, EBML)) return classifyEbml(head);
  if (ascii(head, 0, 6) === "GIF87a" || ascii(head, 0, 6) === "GIF89a") return "gif";
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WEBP") return "webp";
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WAVE") return "wav";
  if (ascii(head, 0, 2) === "BM") return "bmp";
  if (ascii(head, 0, 4) === "II*\0" || ascii(head, 0, 4) === "MM\0*") return "tiff";
  if (ascii(head, 0, 4) === "OggS") return "ogg";
  if (ascii(head, 0, 4) === "fLaC") return "flac";
  if (ascii(head, 0, 3) === "ID3") return "mp3";
  if (ascii(head, 0, 5) === "%PDF-") return "pdf";
  if (
    startsWith(head, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(head, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWith(head, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return await detectZipFormat(file);
  }

  const ftyp = classifyFtyp(ftypBrand(head));
  if (ftyp) return ftyp;

  const byte1 = head[1] ?? 0;
  if (head[0] === 0xff && (byte1 & 0xf6) === 0xf0) return "adts";
  if (head[0] === 0xff && (byte1 & 0xe0) === 0xe0) return "mp3";
  if (await looksLikeMpegTs(file)) return "mpeg-ts";
  if (looksLikeSvg(head, file)) return "svg";
  if (await isTextLike(file)) return "text";
  return "unknown";
}
