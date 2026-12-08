import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { decode, decodeFrames, encode } from "modern-gif";
import {
  assertSupportedForUpload,
  detectUploadFormat,
  kindForFormat,
  MetadataUnsupportedError,
  preflightUploadBatch,
  stripGifMetadata,
  stripImageBlob,
  stripImageMetadata,
} from "../src/lib/metadata-sanitizer/index.ts";
import {
  hasSubtitleTracks,
  sanitizeMediaFile,
  scrubMp4MuxerStrings,
  stripWebmMetadata,
  zeroMp4Times,
} from "../src/lib/metadata-sanitizer/media-bytes.ts";
import { describeMetadataError } from "../src/lib/metadata-sanitizer/messages.ts";
import { sanitizeOfficeFile } from "../src/lib/metadata-sanitizer/office-bytes.ts";
import { sanitizePdfFile } from "../src/lib/metadata-sanitizer/pdf-bytes.ts";

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

function makeFile(bytes: Uint8Array | number[], name: string, type = "") {
  return new File([new Uint8Array(bytes)], name, { type });
}

function ftyp(brand: string): Uint8Array {
  const body = concat(ascii(brand), new Uint8Array([0, 0, 0, 0]), ascii("isom"));
  const header = new Uint8Array(8);
  new DataView(header.buffer).setUint32(0, 8 + body.byteLength);
  header.set(ascii("ftyp"), 4);
  return concat(header, body);
}

function zip(files: Record<string, Uint8Array | string>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, value] of Object.entries(files)) {
    entries[name] = typeof value === "string" ? strToU8(value) : value;
  }
  return zipSync(entries);
}

function ooxml(prefix: "word" | "xl" | "ppt", macro = false): Uint8Array {
  const mainPart = {
    word: "word/document.xml",
    xl: "xl/workbook.xml",
    ppt: "ppt/presentation.xml",
  }[prefix];
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8("<Types/>"),
    "_rels/.rels": strToU8("<Relationships/>"),
    [mainPart]: strToU8("<document/>"),
    "docProps/core.xml": strToU8("<cp:coreProperties/>"),
  };
  if (macro) files[`${prefix}/vbaProject.bin`] = new Uint8Array([1, 2, 3]);
  return zip(files);
}

test("detects common image signatures even when MIME is generic", async () => {
  const cases: Array<[string, Uint8Array]> = [
    [
      "jpeg",
      concat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), ascii("JFIF"), new Uint8Array([0xff, 0xd9])),
    ],
    [
      "png",
      concat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ascii("IHDR")),
    ],
    ["webp", concat(ascii("RIFF"), new Uint8Array([0, 0, 0, 0]), ascii("WEBPVP8 "))],
    ["gif", concat(ascii("GIF89a"), new Uint8Array([1, 0, 1, 0, 0, 0, 0]))],
    ["bmp", concat(ascii("BM"), new Uint8Array(16))],
    ["tiff", concat(ascii("II*\0"), new Uint8Array(8))],
  ];
  for (const [format, bytes] of cases) {
    assert.equal(
      await detectUploadFormat(makeFile(bytes, "attachment.bin", "application/octet-stream")),
      format,
    );
  }
});

test("detects AVIF/HEIC, video, audio, TS, and PDF signatures", async () => {
  assert.equal(await detectUploadFormat(makeFile(ftyp("avif"), "x.bin")), "avif");
  assert.equal(await detectUploadFormat(makeFile(ftyp("heic"), "x.bin")), "heic");
  assert.equal(await detectUploadFormat(makeFile(ftyp("isom"), "x.bin")), "mp4");
  assert.equal(await detectUploadFormat(makeFile(ftyp("qt  "), "x.bin")), "mov");
  assert.equal(
    await detectUploadFormat(
      makeFile(concat(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), ascii("webm")), "x.bin"),
    ),
    "webm",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(concat(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), ascii("matroska")), "x.bin"),
    ),
    "mkv",
  );
  assert.equal(await detectUploadFormat(makeFile(ascii("OggS\0\0"), "x.bin")), "ogg");
  assert.equal(
    await detectUploadFormat(
      makeFile(concat(ascii("RIFF"), new Uint8Array(4), ascii("WAVEfmt ")), "x.bin"),
    ),
    "wav",
  );
  assert.equal(await detectUploadFormat(makeFile(ascii("fLaC\0\0"), "x.bin")), "flac");
  assert.equal(
    await detectUploadFormat(makeFile(concat(ascii("ID3"), new Uint8Array(8)), "x.bin")),
    "mp3",
  );
  assert.equal(
    await detectUploadFormat(makeFile(new Uint8Array([0xff, 0xf1, 0x50, 0x80]), "x.bin")),
    "adts",
  );
  assert.equal(
    await detectUploadFormat(makeFile(new Uint8Array([0xff, 0xfb, 0x90, 0x64]), "x.bin")),
    "mp3",
  );
  const ts = new Uint8Array(377);
  ts[0] = 0x47;
  ts[188] = 0x47;
  ts[376] = 0x47;
  assert.equal(await detectUploadFormat(makeFile(ts, "x.bin")), "mpeg-ts");
  assert.equal(
    await detectUploadFormat(makeFile(concat(ascii("%PDF-1.7\n"), new Uint8Array(8)), "x.bin")),
    "pdf",
  );
});

test("classifies OOXML and ODF packages from central-directory entry names", async () => {
  assert.equal(await detectUploadFormat(makeFile(ooxml("word"), "x.bin")), "docx");
  assert.equal(await detectUploadFormat(makeFile(ooxml("xl"), "x.bin")), "xlsx");
  assert.equal(await detectUploadFormat(makeFile(ooxml("ppt"), "x.bin")), "pptx");
  assert.equal(await detectUploadFormat(makeFile(ooxml("word", true), "x.bin")), "docm");
  assert.equal(await detectUploadFormat(makeFile(ooxml("xl", true), "x.bin")), "xlsm");
  assert.equal(await detectUploadFormat(makeFile(ooxml("ppt", true), "x.bin")), "pptm");

  const odt = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
    "META-INF/manifest.xml": strToU8("<manifest/>"),
  });
  assert.equal(await detectUploadFormat(makeFile(odt, "x.bin")), "odt");
  const ods = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.spreadsheet"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
  });
  assert.equal(await detectUploadFormat(makeFile(ods, "x.bin")), "ods");
  const odp = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.presentation"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
  });
  assert.equal(await detectUploadFormat(makeFile(odp, "x.bin")), "odp");
});

test("classifies text-like content and refuses NUL-bearing binary", async () => {
  assert.equal(
    await detectUploadFormat(
      makeFile(ascii('<html><meta name="author" content="Ada"></html>'), "page.html"),
    ),
    "text",
  );
  assert.equal(
    await detectUploadFormat(makeFile(ascii('{"author":"Ada"}'), "data.json", "application/json")),
    "text",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(ascii("export const answer = 42;"), "answer.ts", "application/octet-stream"),
    ),
    "text",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(
        new Uint8Array([
          0x4e, 0x6f, 0x6d, 0x62, 0x72, 0x65, 0x2c, 0x41, 0x75, 0x74, 0x6f, 0x72, 0x0a, 0x41, 0x6e,
          0x61, 0x2c, 0xe9,
        ]),
        "notes.csv",
        "text/csv",
      ),
    ),
    "text",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(new Uint8Array([0, 0, 0, 1, 0xff, 0xfe]), "blob.bin", "application/octet-stream"),
    ),
    "unknown",
  );
});

test("returns unknown for archives and legacy/unsupported media", async () => {
  assert.equal(
    await detectUploadFormat(makeFile(zip({ "readme.txt": "hello" }), "files.zip")),
    "unknown",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(
        concat(
          new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
          new Uint8Array(32),
        ),
        "old.doc",
        "application/msword",
      ),
    ),
    "unknown",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(concat(ascii("RIFF"), new Uint8Array(4), ascii("AVI ")), "x.avi"),
    ),
    "unknown",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(
        concat(
          new Uint8Array([0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11]),
          new Uint8Array(32),
        ),
        "x.wmv",
      ),
    ),
    "unknown",
  );
  assert.equal(
    await detectUploadFormat(makeFile(concat(ascii("FLV\x01"), new Uint8Array(16)), "x.flv")),
    "unknown",
  );
  assert.equal(
    await detectUploadFormat(
      makeFile(
        zipSync({
          mimetype: [strToU8("application/epub+zip"), { level: 0 }],
          "META-INF/container.xml": strToU8("<container/>"),
        }),
        "book.epub",
      ),
    ),
    "unknown",
  );
});

test("assertSupportedForUpload accepts supported formats and rejects the rest", () => {
  for (const format of [
    "jpeg",
    "png",
    "webp",
    "gif",
    "mp4",
    "mov",
    "webm",
    "mkv",
    "mp3",
    "wav",
    "flac",
    "ogg",
    "adts",
    "mpeg-ts",
    "pdf",
    "docx",
    "xlsx",
    "pptx",
    "odt",
    "ods",
    "odp",
    "text",
  ] as const) {
    assert.doesNotThrow(() => assertSupportedForUpload(format));
  }
  for (const format of ["unknown"] as const) {
    assert.throws(
      () => assertSupportedForUpload(format),
      (error: unknown) =>
        error instanceof MetadataUnsupportedError && error.code === "unsupported-format",
    );
  }
});

test("kindForFormat groups formats for the upload orchestrator", () => {
  assert.equal(kindForFormat("jpeg"), "image");
  assert.equal(kindForFormat("gif"), "image");
  assert.equal(kindForFormat("mp4"), "video");
  assert.equal(kindForFormat("mp3"), "audio");
  assert.equal(kindForFormat("pdf"), "document");
  assert.equal(kindForFormat("docx"), "document");
  assert.equal(kindForFormat("text"), "text");
  assert.equal(kindForFormat("unknown"), "unknown");
});

function u16le(value: number): Uint8Array {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32le(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function u32be(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, false);
  return bytes;
}

function containsAscii(bytes: Uint8Array, text: string): boolean {
  return new TextDecoder("windows-1252").decode(bytes).includes(text);
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return concat(new Uint8Array([0xff, marker, length >> 8, length & 0xff]), payload);
}

function exifTiff(orientation: number): Uint8Array {
  const make = ascii("SecretCam\0");
  const model = ascii("TestPhone\0");
  const date = ascii("2026:12:07 12:34:56\0");
  const entries = new Uint8Array(4 * 12);
  const view = new DataView(entries.buffer);
  const dataStart = 8 + 2 + entries.length + 4;
  view.setUint16(0, 0x0112, true);
  view.setUint16(2, 3, true);
  view.setUint32(4, 1, true);
  view.setUint16(8, orientation, true);
  view.setUint16(12, 0x010f, true);
  view.setUint16(14, 2, true);
  view.setUint32(16, make.length, true);
  view.setUint32(20, dataStart, true);
  view.setUint16(24, 0x0110, true);
  view.setUint16(26, 2, true);
  view.setUint32(28, model.length, true);
  view.setUint32(32, dataStart + make.length, true);
  view.setUint16(36, 0x0132, true);
  view.setUint16(38, 2, true);
  view.setUint32(40, date.length, true);
  view.setUint32(44, dataStart + make.length + model.length, true);
  return concat(ascii("II"), u16le(42), u32le(8), u16le(4), entries, u32le(0), make, model, date);
}

function makeJpeg(): Uint8Array {
  return concat(
    new Uint8Array([0xff, 0xd8]),
    jpegSegment(0xe0, concat(ascii("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0]))),
    jpegSegment(0xe1, concat(ascii("Exif\0\0"), exifTiff(6))),
    jpegSegment(0xed, concat(ascii("Photoshop 3.0\0"), ascii("AuthorName"))),
    jpegSegment(0xfe, ascii("SecretComment")),
    jpegSegment(0xdb, concat(new Uint8Array([0]), new Uint8Array(64).fill(1))),
    jpegSegment(0xc0, new Uint8Array([8, 0, 1, 0, 1, 1, 1, 0x11, 0])),
    jpegSegment(0xda, new Uint8Array([1, 1, 0, 0, 63, 0])),
    new Uint8Array([0x12, 0x34, 0x56, 0x78]),
    new Uint8Array([0xff, 0xd9]),
  );
}

function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: ((bytes[offset + 5] ?? 0) << 8) | (bytes[offset + 6] ?? 0),
        width: ((bytes[offset + 7] ?? 0) << 8) | (bytes[offset + 8] ?? 0),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function jpegOrientation(bytes: Uint8Array): number | null {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const payload = bytes.subarray(offset + 4, offset + 2 + length);
    if (marker === 0xe1 && asciiAt(payload, 0, 6) === "Exif\0\0") {
      const tiff = payload.subarray(6);
      const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
      const little = asciiAt(tiff, 0, 2) === "II";
      if (view.getUint16(2, little) !== 42) return null;
      let directory = view.getUint32(4, little);
      const count = view.getUint16(directory, little);
      directory += 2;
      for (let index = 0; index < count; index += 1) {
        const entry = directory + index * 12;
        if (view.getUint16(entry, little) === 274) return view.getUint16(entry + 8, little);
      }
    }
    offset += 2 + length;
  }
  return null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value = (CRC_TABLE[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type);
  return concat(u32be(data.length), typeBytes, data, u32be(crc32(concat(typeBytes, data))));
}

function makePng(): Uint8Array {
  return concat(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", concat(u32be(2), u32be(2), new Uint8Array([8, 2, 0, 0, 0]))),
    pngChunk("tRNS", new Uint8Array([0, 0, 0, 0, 0, 0])),
    pngChunk("iCCP", concat(ascii("sRGB\0"), new Uint8Array([0, 0x78, 0x9c, 0x01]))),
    pngChunk("tEXt", concat(ascii("Author\0"), ascii("Ada"))),
    pngChunk("zTXt", concat(ascii("Comment\0"), new Uint8Array([0, 0x78, 0x9c]))),
    pngChunk("iTXt", concat(ascii("Description\0"), new Uint8Array([0, 0, 0, 0]), ascii("Secret"))),
    pngChunk("eXIf", exifTiff(6)),
    pngChunk("tIME", new Uint8Array([0x07, 0xea, 12, 7, 12, 34, 56])),
    pngChunk("prVt", ascii("Hidden")),
    pngChunk("IDAT", new Uint8Array([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01])),
    pngChunk("IEND", new Uint8Array()),
  );
}

function pngChunkTypes(bytes: Uint8Array): string[] {
  const types: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
    types.push(asciiAt(bytes, offset + 4, 4));
    offset += 12 + length;
  }
  return types;
}

function riffChunk(fourcc: string, data: Uint8Array): Uint8Array {
  const padding = data.length % 2 ? new Uint8Array([0]) : new Uint8Array();
  return concat(ascii(fourcc), u32le(data.length), data, padding);
}

function makeWebp(): Uint8Array {
  const body = concat(
    ascii("WEBP"),
    riffChunk(
      "VP8X",
      concat(new Uint8Array([0x2c, 0, 0, 0]), new Uint8Array([1, 0, 0]), new Uint8Array([1, 0, 0])),
    ),
    riffChunk("ICCP", ascii("icc")),
    riffChunk("EXIF", ascii("GPSLatitude")),
    riffChunk("XMP ", ascii("AuthorAda")),
    riffChunk("VP8L", new Uint8Array([0x2f, 0, 0, 0, 0])),
  );
  return concat(ascii("RIFF"), u32le(body.length), body);
}

function webpChunks(bytes: Uint8Array): Array<{ fourcc: string; data: Uint8Array }> {
  const chunks: Array<{ fourcc: string; data: Uint8Array }> = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4).getUint32(0, true);
    chunks.push({
      fourcc: asciiAt(bytes, offset, 4),
      data: bytes.subarray(offset + 8, offset + 8 + length),
    });
    offset += 8 + length + (length % 2);
  }
  return chunks;
}

function box(type: string, payload: Uint8Array): Uint8Array {
  const output = new Uint8Array(8 + payload.length);
  new DataView(output.buffer).setUint32(0, output.length, false);
  output.set(ascii(type), 4);
  output.set(payload, 8);
  return output;
}

function mp4TimeBox(type: string, creation: number, modification: number): Uint8Array {
  const payload = new Uint8Array(24);
  const view = new DataView(payload.buffer);
  view.setUint32(4, creation, false);
  view.setUint32(8, modification, false);
  return box(type, payload);
}

function mp4Times(bytes: Uint8Array, type: string): Array<[number, number]> {
  const times: Array<[number, number]> = [];
  const needle = ascii(type);
  for (let index = 0; index + 12 < bytes.length; index += 1) {
    if (!bytes.subarray(index, index + 4).every((value, offset) => value === needle[offset])) {
      continue;
    }
    const payload = index + 4;
    const view = new DataView(bytes.buffer, bytes.byteOffset + payload, 12);
    times.push([view.getUint32(4, false), view.getUint32(8, false)]);
  }
  return times;
}

function ebmlSize(value: number): Uint8Array {
  if (value < 0x7f) return new Uint8Array([0x80 | value]);
  return new Uint8Array([0x40 | (value >> 8), value & 0xff]);
}

function ebmlElement(id: number[], payload: Uint8Array): Uint8Array {
  return concat(new Uint8Array(id), ebmlSize(payload.length), payload);
}

async function makeAnnotatedGif(): Promise<Uint8Array> {
  const frames = [0, 1].map((index) => {
    const data = new Uint8ClampedArray(2 * 2 * 4);
    for (let pixel = 0; pixel < 4; pixel += 1) {
      data[pixel * 4] = (index * 90 + 30) % 255;
      data[pixel * 4 + 1] = (index * 50 + 80) % 255;
      data[pixel * 4 + 2] = 160;
      data[pixel * 4 + 3] = 255;
    }
    return { data, delay: 120 + index * 40 };
  });
  const encoded = new Uint8Array(
    await encode({ width: 2, height: 2, looped: true, loopCount: 0, frames }),
  );
  const trailer = encoded[encoded.length - 1] === 0x3b ? encoded.length - 1 : encoded.length;
  const comment = concat(
    new Uint8Array([0x21, 0xfe, 13]),
    ascii("SecretComment"),
    new Uint8Array([0]),
  );
  const xmpData = ascii("<x:xmpmeta>AuthorAda</x:xmpmeta>");
  const xmp = concat(
    new Uint8Array([0x21, 0xff, 11]),
    ascii("XMP DataXMP"),
    new Uint8Array([xmpData.length]),
    xmpData,
    new Uint8Array([0]),
  );
  return concat(encoded.subarray(0, trailer), comment, xmp, encoded.subarray(trailer));
}

test("JPEG stripper drops metadata while preserving orientation, dimensions, and scan data", () => {
  const input = makeJpeg();
  assert.equal(jpegOrientation(input), 6);
  const output = stripImageMetadata(input, "jpeg", { keepOrientation: true });

  assert.ok(!containsAscii(output, "SecretCam"));
  assert.ok(!containsAscii(output, "TestPhone"));
  assert.ok(!containsAscii(output, "2026:12:07"));
  assert.ok(!containsAscii(output, "SecretComment"));
  assert.ok(!containsAscii(output, "AuthorName"));
  assert.equal(jpegOrientation(output), 6);
  assert.deepEqual(jpegSize(output), { width: 1, height: 1 });

  assert.deepEqual(output.subarray(output.length - 6), input.subarray(input.length - 6));

  const withoutOrientation = stripImageMetadata(input, "jpeg");
  assert.equal(jpegOrientation(withoutOrientation), null);
  assert.ok(!containsAscii(withoutOrientation, "Exif"));
});

test("PNG stripper keeps rendering-critical chunks and drops every ancillary metadata chunk", () => {
  const output = stripImageMetadata(makePng(), "png");
  assert.deepEqual(pngChunkTypes(output), ["IHDR", "tRNS", "iCCP", "IDAT", "IEND"]);
  assert.ok(!containsAscii(output, "Ada"));
  assert.ok(!containsAscii(output, "Secret"));
  assert.ok(!containsAscii(output, "Hidden"));
});

test("WebP stripper drops EXIF/XMP, clears VP8X flags, and preserves the image chunks", () => {
  const output = stripImageMetadata(makeWebp(), "webp");
  const chunks = webpChunks(output);
  assert.deepEqual(
    chunks.map((chunk) => chunk.fourcc),
    ["VP8X", "ICCP", "VP8L"],
  );
  assert.equal(chunks[0]?.data[0], 0x20);
  assert.equal(
    new DataView(output.buffer, output.byteOffset + 4, 4).getUint32(0, true),
    output.length - 8,
  );
  assert.ok(!containsAscii(output, "GPSLatitude"));
  assert.ok(!containsAscii(output, "AuthorAda"));
});

test("GIF stripper removes comment/XMP extensions without changing frames, delays, loop, or pixels", async () => {
  const input = await makeAnnotatedGif();
  assert.ok(containsAscii(input, "SecretComment"));
  assert.ok(containsAscii(input, "XMP DataXMP"));

  const output = stripGifMetadata(input);
  assert.ok(!containsAscii(output, "SecretComment"));
  assert.ok(!containsAscii(output, "XMP DataXMP"));
  assert.ok(containsAscii(output, "NETSCAPE2.0"));

  const beforeMeta = decode(input.buffer as ArrayBuffer);
  const afterMeta = decode(output.buffer as ArrayBuffer);
  assert.equal(afterMeta.width, beforeMeta.width);
  assert.equal(afterMeta.height, beforeMeta.height);
  assert.equal(afterMeta.looped, beforeMeta.looped);
  assert.equal(afterMeta.loopCount, beforeMeta.loopCount);

  const before = decodeFrames(input.buffer as ArrayBuffer);
  const after = decodeFrames(output.buffer as ArrayBuffer);
  assert.equal(after.length, before.length);
  for (let index = 0; index < before.length; index += 1) {
    assert.equal(after[index]?.delay, before[index]?.delay);
    assert.deepEqual([...(after[index]?.data ?? [])], [...(before[index]?.data ?? [])]);
  }
});

test("zeroMp4Times clears mvhd, tkhd, and mdhd timestamps without changing box sizes", () => {
  const input = concat(
    box("ftyp", ascii("isom")),
    box(
      "moov",
      concat(
        mp4TimeBox("mvhd", 111, 222),
        box("trak", mp4TimeBox("tkhd", 333, 444)),
        box("mdia", mp4TimeBox("mdhd", 555, 666)),
      ),
    ),
  );
  assert.deepEqual(mp4Times(input, "mvhd"), [[111, 222]]);
  assert.deepEqual(mp4Times(input, "tkhd"), [[333, 444]]);
  assert.deepEqual(mp4Times(input, "mdhd"), [[555, 666]]);

  const output = zeroMp4Times(input);
  assert.equal(output.length, input.length);
  assert.deepEqual(mp4Times(output, "mvhd"), [[0, 0]]);
  assert.deepEqual(mp4Times(output, "tkhd"), [[0, 0]]);
  assert.deepEqual(mp4Times(output, "mdhd"), [[0, 0]]);
  assert.ok(containsAscii(output, "ftyp"));
});

test("stripWebmMetadata zeroes DateUTC and leaves other elements untouched", () => {
  const date = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const info = ebmlElement(
    [0x15, 0x49, 0xa9, 0x66],
    concat(
      ebmlElement([0x4d, 0x80], ascii("Mediabunny")),
      ebmlElement([0x44, 0x61], date),
      ebmlElement([0x57, 0x41], ascii("Mediabunny")),
    ),
  );
  const input = concat(
    ebmlElement([0x1a, 0x45, 0xdf, 0xa3], new Uint8Array([0])),
    ebmlElement([0x18, 0x53, 0x80, 0x67], info),
  );

  const output = stripWebmMetadata(input);
  const dateIndex = output.findIndex(
    (value, index) => value === 0x44 && output[index + 1] === 0x61,
  );
  assert.ok(dateIndex >= 0);
  assert.equal(output[dateIndex + 2], 0x88);
  assert.deepEqual([...output.subarray(dateIndex + 3, dateIndex + 11)], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(!containsAscii(output, "Mediabunny"));
  assert.ok(containsAscii(output, "SilverChat"));
  assert.equal(output.length, input.length);
});

test("scrubMp4MuxerStrings clears Mediabunny handler and encoder names in moov", () => {
  const handler = box(
    "hdlr",
    concat(new Uint8Array(8), ascii("MediabunnyVideoHandler"), new Uint8Array([0])),
  );
  const encoder = box("udta", box("data", concat(new Uint8Array(8), ascii("Mediabunny v1.66.5"))));
  const input = concat(box("ftyp", ascii("isom")), box("moov", concat(handler, encoder)));
  const output = scrubMp4MuxerStrings(new Uint8Array(input));
  assert.ok(!containsAscii(output, "Mediabunny"));
  assert.ok(containsAscii(output, "SilverChat"));
  assert.equal(output.length, input.length);
});

test("hasSubtitleTracks detects MP4 handler types and WebM TrackType subtitles", () => {
  const mp4Handler = concat(ascii("hdlr"), new Uint8Array(8), ascii("sbtl"));
  assert.equal(hasSubtitleTracks(mp4Handler, "mp4"), true);
  const timecodeHandler = concat(ascii("hdlr"), new Uint8Array(8), ascii("tmcd"));
  assert.equal(hasSubtitleTracks(timecodeHandler, "mp4"), false);
  assert.equal(hasSubtitleTracks(new Uint8Array([0x83, 0x81, 0x11]), "webm"), true);
  assert.equal(hasSubtitleTracks(new Uint8Array([0x83, 0x81, 0x01]), "webm"), false);
});

test("sanitizeMediaFile rejects files over the 50 MiB media cap before loading Mediabunny", async () => {
  const oversized = new File([new Uint8Array(50 * 1024 * 1024 + 1)], "big.mp4", {
    type: "video/mp4",
  });
  await assert.rejects(
    () => sanitizeMediaFile(oversized),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "too-large",
  );
});

test("PDF guardrails reject signed and oversized files before starting qpdf", async () => {
  const signed = new File(
    [new TextEncoder().encode("%PDF-1.7\n/ByteRange [0 1 2 3] /Type /Sig\n")],
    "signed.pdf",
    { type: "application/pdf" },
  );
  await assert.rejects(
    () => sanitizePdfFile(signed),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "signed",
  );

  const huge = new File([new Uint8Array(25 * 1024 * 1024 + 1)], "huge.pdf", {
    type: "application/pdf",
  });
  await assert.rejects(
    () => sanitizePdfFile(huge),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "too-large",
  );
});

function makeDocx(signed = false): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<Types><Override PartName="/word/document.xml" ContentType="application/xml"/><Override PartName="/docProps/core.xml" ContentType="application/xml"/><Override PartName="/docProps/app.xml" ContentType="application/xml"/><Override PartName="/docProps/thumbnail.jpeg" ContentType="image/jpeg"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<Relationships><Relationship Id="rId1" Type="officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="core" Target="docProps/core.xml"/><Relationship Id="rId3" Type="app" Target="docProps/app.xml"/><Relationship Id="rId4" Type="thumb" Target="docProps/thumbnail.jpeg"/></Relationships>',
    ),
    "word/document.xml": strToU8(
      '<w:document><w:body><w:p w:rsidR="00AB12" w:rsidRPr="00CD34"><w:rsidRoot w:val="00EF56"/><w:t>Hello</w:t></w:p></w:body></w:document>',
    ),
    "word/media/image1.jpeg": makeJpeg(),
    "docProps/core.xml": strToU8(
      "<cp:coreProperties><dc:creator>SecretAuthor</dc:creator><dc:title>SecretTitle</dc:title></cp:coreProperties>",
    ),
    "docProps/app.xml": strToU8("<Properties><Company>SecretCompany</Company></Properties>"),
    "docProps/thumbnail.jpeg": ascii("SecretThumb"),
  };
  if (signed) files["_xmlsignatures/sig1.xml"] = strToU8("<Signature/>");
  return zip(files);
}

test("OOXML sanitizer removes document properties, thumbnails, rsid, and embedded image metadata", async () => {
  const result = await sanitizeOfficeFile(
    new File([new Uint8Array(makeDocx())], "document.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
    "docx",
  );
  const files = unzipSync(new Uint8Array(await result.file.arrayBuffer()));
  assert.ok(files["word/document.xml"]);
  assert.ok(files["[Content_Types].xml"]);
  assert.ok(!Object.keys(files).some((name) => name.startsWith("docProps/")));
  assert.ok(!containsAscii(files["_rels/.rels"] ?? new Uint8Array(), "docProps"));
  assert.ok(!containsAscii(files["[Content_Types].xml"] ?? new Uint8Array(), "docProps"));
  const document = new TextDecoder().decode(files["word/document.xml"]);
  assert.ok(!document.includes("rsid"));
  assert.ok(!document.includes("00AB12"));
  assert.ok(!document.includes("00EF56"));
  const image = files["word/media/image1.jpeg"] ?? new Uint8Array();
  assert.ok(!containsAscii(image, "SecretCam"));
  assert.ok(!containsAscii(image, "TestPhone"));
  assert.equal(jpegOrientation(image), 6);
});

test("OOXML sanitizer rejects signed packages and corrupt archives", async () => {
  await assert.rejects(
    () =>
      sanitizeOfficeFile(
        new File([new Uint8Array(makeDocx(true))], "signed.docx", {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
        "docx",
      ),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "signed",
  );
  await assert.rejects(
    () =>
      sanitizeOfficeFile(
        new File([new Uint8Array(ascii("not a zip"))], "broken.docx", {
          type: "application/octet-stream",
        }),
        "docx",
      ),
    /Upload metadata sanitization failed/,
  );
});

test("ODF sanitizer replaces meta.xml, removes thumbnails, and keeps mimetype first and stored", async () => {
  const odt = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
    "meta.xml": strToU8(
      "<office:document-meta><office:meta><dc:creator>SecretAuthor</dc:creator><meta:generator>SecretApp</meta:generator></office:meta></office:document-meta>",
    ),
    "META-INF/manifest.xml": strToU8(
      '<manifest:manifest><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="Thumbnails/thumbnail.png" manifest:media-type="image/png"/><manifest:file-entry manifest:full-path="Pictures/photo.jpeg" manifest:media-type="image/jpeg"/></manifest:manifest>',
    ),
    "Thumbnails/thumbnail.png": ascii("SecretThumb"),
    "Pictures/photo.jpeg": makeJpeg(),
  });
  const result = await sanitizeOfficeFile(
    new File([new Uint8Array(odt)], "document.odt", {
      type: "application/vnd.oasis.opendocument.text",
    }),
    "odt",
  );
  const bytes = new Uint8Array(await result.file.arrayBuffer());
  const files = unzipSync(bytes);
  assert.ok(!files["Thumbnails/thumbnail.png"]);
  assert.ok(!containsAscii(files["meta.xml"] ?? new Uint8Array(), "SecretAuthor"));
  assert.ok(!containsAscii(files["meta.xml"] ?? new Uint8Array(), "SecretApp"));
  assert.ok(!containsAscii(files["META-INF/manifest.xml"] ?? new Uint8Array(), "Thumbnails/"));
  assert.ok(!containsAscii(files["Pictures/photo.jpeg"] ?? new Uint8Array(), "SecretCam"));
  assert.equal(jpegOrientation(files["Pictures/photo.jpeg"] ?? new Uint8Array()), 6);

  const nameLength = (bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8);
  assert.equal(asciiAt(bytes, 30, nameLength), "mimetype");
  assert.equal((bytes[8] ?? 0) | ((bytes[9] ?? 0) << 8), 0);
});

test("ODF sanitizer blocks encrypted and signed packages", async () => {
  const encrypted = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
    "META-INF/manifest.xml": strToU8(
      '<manifest:manifest><manifest:file-entry manifest:full-path="meta.xml" manifest:encryption-data="x"/></manifest:manifest>',
    ),
  });
  await assert.rejects(
    () =>
      sanitizeOfficeFile(
        new File([new Uint8Array(encrypted)], "encrypted.odt", {
          type: "application/vnd.oasis.opendocument.text",
        }),
        "odt",
      ),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "encrypted",
  );

  const signed = zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8("<office:document-content/>"),
    "META-INF/documentsignatures.xml": strToU8("<signatures/>"),
  });
  await assert.rejects(
    () =>
      sanitizeOfficeFile(
        new File([new Uint8Array(signed)], "signed.odt", {
          type: "application/vnd.oasis.opendocument.text",
        }),
        "odt",
      ),
    (error: unknown) => error instanceof MetadataUnsupportedError && error.code === "signed",
  );
});

test("stripImageBlob detects and strips JPEG, WebP, and GIF payloads", async () => {
  const jpeg = await stripImageBlob(new Blob([new Uint8Array(makeJpeg())], { type: "image/jpeg" }));
  const jpegBytes = new Uint8Array(await jpeg.arrayBuffer());
  assert.ok(!containsAscii(jpegBytes, "SecretCam"));
  assert.equal(jpegOrientation(jpegBytes), 6);

  const webp = await stripImageBlob(new Blob([new Uint8Array(makeWebp())], { type: "image/webp" }));
  const webpBytes = new Uint8Array(await webp.arrayBuffer());
  assert.ok(!containsAscii(webpBytes, "GPSLatitude"));
  assert.ok(!containsAscii(webpBytes, "AuthorAda"));

  const gif = await stripImageBlob(
    new Blob([new Uint8Array(await makeAnnotatedGif())], { type: "image/gif" }),
  );
  const gifBytes = new Uint8Array(await gif.arrayBuffer());
  assert.ok(!containsAscii(gifBytes, "SecretComment"));
  assert.ok(!containsAscii(gifBytes, "XMP DataXMP"));

  const untouched = await stripImageBlob(
    new Blob([new Uint8Array([0x42, 0x4d])], { type: "image/bmp" }),
  );
  assert.equal(untouched.size, 2);
});

test("preflightUploadBatch blocks a whole batch when any file is unsupported", async () => {
  const supported = await preflightUploadBatch([
    new File([new Uint8Array(makePng())], "photo.png", { type: "image/png" }),
    new File([new TextEncoder().encode("hello")], "notes.txt", { type: "text/plain" }),
  ]);
  assert.equal(supported.ok, true);
  assert.equal(supported.unsupported.length, 0);

  const archive = new File([new Uint8Array(zip({ "readme.txt": "hello" }))], "files.zip", {
    type: "application/zip",
  });
  const blocked = await preflightUploadBatch([
    new File([new Uint8Array(makePng())], "photo.png", { type: "image/png" }),
    archive,
  ]);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.unsupported.length, 1);
  assert.equal(blocked.unsupported[0]?.file, archive);
  assert.equal(blocked.unsupported[0]?.reason, "unsupported-format");
});

test("describeMetadataError maps stable codes to localized actionable messages", () => {
  const say = (_en: string, es: string) => es;
  assert.equal(
    describeMetadataError(new MetadataUnsupportedError("subtitles"), say),
    "Este video tiene pistas de subtítulos. Quita los subtítulos primero.",
  );
  assert.equal(
    describeMetadataError(new MetadataUnsupportedError("signed"), say),
    "Este archivo está firmado digitalmente y no se puede limpiar sin invalidar la firma. Quita la firma primero.",
  );
  assert.equal(
    describeMetadataError(new MetadataUnsupportedError("too-large"), say),
    "Este archivo es demasiado grande para limpiarlo de forma segura. Usa uno más pequeño.",
  );
  assert.equal(describeMetadataError(new Error("other"), say), null);
});
