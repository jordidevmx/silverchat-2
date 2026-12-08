import type { InputFormat, InputTrack, OutputFormat } from "mediabunny";
import { detectUploadFormat } from "./sniff.ts";
import {
  type DetectedFormat,
  MetadataAbortError,
  MetadataSanitizationError,
  MetadataUnsupportedError,
  type SanitizedFile,
  type SanitizeOptions,
  type SanitizerWarning,
} from "./types.ts";

export type MediaFormat = Extract<
  DetectedFormat,
  "mp4" | "mov" | "webm" | "mkv" | "ogg" | "mp3" | "wav" | "flac" | "adts" | "mpeg-ts"
>;

export function isMediaFormat(format: DetectedFormat): format is MediaFormat {
  return (
    format === "mp4" ||
    format === "mov" ||
    format === "webm" ||
    format === "mkv" ||
    format === "ogg" ||
    format === "mp3" ||
    format === "wav" ||
    format === "flac" ||
    format === "adts" ||
    format === "mpeg-ts"
  );
}

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new MetadataAbortError();
}

function readU32(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, false);
}

function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint32(offset, value, false);
}

const MP4_CONTAINERS = new Set(["moov", "trak", "mdia"]);
const MP4_TIME_BOXES = new Set(["mvhd", "tkhd", "mdhd"]);

function patchMp4Times(bytes: Uint8Array, start: number, end: number): void {
  let offset = start;
  while (offset + 8 <= end) {
    let size = readU32(bytes, offset);
    if (size === 0) size = end - offset;
    if (size < 8) return;
    if (size === 1) {
      if (offset + 16 > end) return;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const large = Number(view.getBigUint64(offset + 8, false));
      if (!Number.isSafeInteger(large) || large < 16) return;
      size = large;
    }
    if (offset + size > end) return;
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    );
    const payload = offset + (size === 1 ? 16 : 8);
    if (MP4_TIME_BOXES.has(type)) {
      const version = bytes[payload] ?? 0;
      if (version === 1) {
        writeU32(bytes, payload + 4, 0);
        writeU32(bytes, payload + 8, 0);
        writeU32(bytes, payload + 12, 0);
        writeU32(bytes, payload + 16, 0);
      } else {
        writeU32(bytes, payload + 4, 0);
        writeU32(bytes, payload + 8, 0);
      }
    } else if (MP4_CONTAINERS.has(type)) {
      patchMp4Times(bytes, payload, offset + size);
    }
    offset += size;
  }
}

export function zeroMp4Times(bytes: Uint8Array): Uint8Array {
  const output = new Uint8Array(bytes);
  patchMp4Times(output, 0, output.byteLength);
  return output;
}

interface EbmlElement {
  id: number[];
  dataStart: number;
  dataEnd: number;
}

function readVintLength(first: number): number | null {
  for (let length = 1; length <= 8; length += 1) {
    if (first & (0x80 >> (length - 1))) return length;
  }
  return null;
}

function readElement(bytes: Uint8Array, offset: number, end: number): EbmlElement | null {
  const first = bytes[offset];
  if (first === undefined) return null;
  const idLength = readVintLength(first);
  if (!idLength || offset + idLength >= end) return null;
  const id: number[] = [];
  for (let index = 0; index < idLength; index += 1) id.push(bytes[offset + index] ?? 0);

  const sizeByte = bytes[offset + idLength];
  if (sizeByte === undefined) return null;
  const sizeLength = readVintLength(sizeByte);
  if (!sizeLength || offset + idLength + sizeLength > end) return null;

  let size = sizeByte & (0xff >> sizeLength);
  let unknown = size === 0xff >> sizeLength;
  for (let index = 1; index < sizeLength; index += 1) {
    const next = bytes[offset + idLength + index] ?? 0;
    size = size * 256 + next;
    if (next !== 0xff) unknown = false;
  }
  const dataStart = offset + idLength + sizeLength;
  const dataEnd = unknown ? end : Math.min(end, dataStart + size);
  if (dataEnd < dataStart) return null;
  return { id, dataStart, dataEnd };
}

function findElement(
  bytes: Uint8Array,
  start: number,
  end: number,
  target: number[],
): EbmlElement | null {
  let offset = start;
  while (offset < end) {
    const element = readElement(bytes, offset, end);
    if (!element) return null;
    if (
      element.id.length === target.length &&
      element.id.every((value, index) => value === target[index])
    ) {
      return element;
    }
    offset = element.dataEnd;
  }
  return null;
}

function zeroElement(bytes: Uint8Array, element: EbmlElement): void {
  for (let index = element.dataStart; index < element.dataEnd; index += 1) {
    bytes[index] = 0;
  }
}

export function stripWebmMetadata(bytes: Uint8Array): Uint8Array {
  const output = new Uint8Array(bytes);
  const segment = findElement(output, 0, output.byteLength, [0x18, 0x53, 0x80, 0x67]);
  if (!segment) return output;
  const info = findElement(output, segment.dataStart, segment.dataEnd, [0x15, 0x49, 0xa9, 0x66]);
  if (!info) return output;
  const date = findElement(output, info.dataStart, info.dataEnd, [0x44, 0x61]);
  if (date) zeroElement(output, date);
  return output;
}

function outputCandidates(
  mediabunny: typeof import("mediabunny"),
  format: MediaFormat,
  kind: "video" | "audio",
): OutputFormat[] {
  if (kind === "audio") {
    if (format === "mp3") return [new mediabunny.Mp3OutputFormat()];
    if (format === "wav") return [new mediabunny.WavOutputFormat()];
    if (format === "ogg") return [new mediabunny.OggOutputFormat()];
    if (format === "flac") return [new mediabunny.FlacOutputFormat()];
    if (format === "webm" || format === "mkv") return [new mediabunny.WebMOutputFormat()];
    return [new mediabunny.Mp4OutputFormat({ fastStart: "in-memory" })];
  }

  const mp4 = new mediabunny.Mp4OutputFormat({ fastStart: "in-memory" });
  const webm = new mediabunny.WebMOutputFormat();
  if (format === "webm" || format === "mkv") return [webm, mp4];
  return [mp4, webm];
}

function inputFormats(mediabunny: typeof import("mediabunny"), format: MediaFormat): InputFormat[] {
  switch (format) {
    case "mp4":
      return [mediabunny.MP4];
    case "mov":
      return [mediabunny.QTFF];
    case "webm":
      return [mediabunny.WEBM];
    case "mkv":
      return [mediabunny.MATROSKA];
    case "ogg":
      return [mediabunny.OGG];
    case "mp3":
      return [mediabunny.MP3];
    case "wav":
      return [mediabunny.WAVE];
    case "flac":
      return [mediabunny.FLAC];
    case "adts":
      return [mediabunny.ADTS];
    case "mpeg-ts":
      return [mediabunny.MPEG_TS];
  }
}

async function collectTracks(
  input: import("mediabunny").Input,
  format: MediaFormat,
): Promise<{ tracks: InputTrack[]; known: InputTrack[]; kind: "video" | "audio" }> {
  const tracks = await input.getTracks();
  const known: InputTrack[] = [];
  for (const track of tracks) {
    if (track.type === "subtitle") {
      throw new MetadataUnsupportedError("subtitles", format);
    }
    if (track.type !== "video" && track.type !== "audio") continue;
    const codec = await track.getCodec();
    if (codec !== null) known.push(track);
  }
  const hasVideo = tracks.some((track) => track.type === "video");
  const hasAudio = tracks.some((track) => track.type === "audio");
  if (!hasVideo && !hasAudio) {
    throw new MetadataUnsupportedError("unsupported-format", format);
  }
  return { tracks, known, kind: hasVideo ? "video" : "audio" };
}

function outputFile(
  buffer: ArrayBuffer,
  source: File,
  kind: "video" | "audio",
  format: OutputFormat,
  mediabunny: typeof import("mediabunny"),
): { file: File; mime: string } {
  let extension = format.fileExtension;
  let mime = format.mimeType;
  if (kind === "audio") {
    if (format instanceof mediabunny.Mp4OutputFormat) {
      extension = ".m4a";
      mime = "audio/mp4";
    } else if (format instanceof mediabunny.WebMOutputFormat) {
      mime = "audio/webm";
    }
  }
  const base = source.name.replace(/\.[^.]+$/, "").trim() || "media";
  const file = new File([new Uint8Array(buffer)], `${base}${extension}`, { type: mime });
  return { file, mime };
}

export async function sanitizeMediaFile(
  file: File,
  options: SanitizeOptions = {},
): Promise<SanitizedFile> {
  checkAbort(options.signal);
  const mediabunny = await import("mediabunny");
  const format = await detectUploadFormat(file);
  if (!isMediaFormat(format)) {
    throw new MetadataUnsupportedError("unsupported-format", format);
  }

  const input = new mediabunny.Input({
    source: new mediabunny.BlobSource(file),
    formats: inputFormats(mediabunny, format),
  });
  const warnings: SanitizerWarning[] = [];
  try {
    const { tracks, known, kind } = await collectTracks(input, format);
    checkAbort(options.signal);
    const candidates = outputCandidates(mediabunny, format, kind);
    let lastError: unknown;

    for (const candidate of candidates) {
      checkAbort(options.signal);
      const output = new mediabunny.Output({
        format: candidate,
        target: new mediabunny.BufferTarget(),
      });
      let conversion: import("mediabunny").Conversion;
      try {
        conversion = await mediabunny.Conversion.init({
          input,
          output,
          tags: {},
          copy: { mode: "forced" },
          tracks: "all",
          showWarnings: false,
        });
      } catch (error) {
        lastError = error;
        continue;
      }
      if (!conversion.isValid) continue;
      const utilized = new Set(conversion.utilizedTracks);
      if (!known.every((track) => utilized.has(track))) continue;

      const onAbort = () => {
        void conversion.cancel();
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });
      try {
        conversion.onProgress = (progress) => options.onProgress?.(progress);
        await conversion.execute();
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted) throw new MetadataAbortError();
        continue;
      } finally {
        options.signal?.removeEventListener("abort", onAbort);
      }
      if (options.signal?.aborted) throw new MetadataAbortError();

      for (const discarded of conversion.discardedTracks) {
        if (discarded.track.type !== "video" && discarded.track.type !== "audio") continue;
        const codec = await discarded.track.getCodec();
        if (codec === null) {
          warnings.push({
            code: "unknown-codec-track-dropped",
            detail: `track ${discarded.track.id}`,
          });
        }
      }

      const raw = output.target.buffer;
      if (!raw) throw new MetadataSanitizationError("invalid-container", format);
      const bytes = new Uint8Array(raw);
      const cleaned =
        candidate instanceof mediabunny.Mp4OutputFormat ||
        candidate instanceof mediabunny.MovOutputFormat
          ? zeroMp4Times(bytes)
          : candidate instanceof mediabunny.WebMOutputFormat ||
              candidate instanceof mediabunny.MkvOutputFormat
            ? stripWebmMetadata(bytes)
            : bytes;
      const durationSeconds = await input.computeDuration().catch(() => undefined);
      checkAbort(options.signal);
      const { file: sanitized } = outputFile(
        cleaned.buffer as ArrayBuffer,
        file,
        kind,
        candidate,
        mediabunny,
      );
      return {
        file: sanitized,
        format,
        kind,
        durationSeconds,
        warnings,
      };
    }

    throw new MetadataSanitizationError(
      tracks.length === 0 ? "unreadable" : "codec-not-copyable",
      format,
      lastError,
    );
  } catch (error) {
    if (error instanceof MetadataUnsupportedError) throw error;
    if (error instanceof MetadataAbortError) throw error;
    if (error instanceof MetadataSanitizationError) throw error;
    if (options.signal?.aborted) throw new MetadataAbortError();
    throw new MetadataSanitizationError("unreadable", format, error);
  } finally {
    input.dispose();
  }
}
