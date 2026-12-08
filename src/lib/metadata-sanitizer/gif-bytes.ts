import { MetadataSanitizationError, type SanitizeOptions } from "./types.ts";

const LOOP_APPLICATIONS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0"]);

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new DOMException("Metadata sanitization cancelled", "AbortError");
  }
}

function asciiAt(bytes: Uint8Array, offset: number, value: string): boolean {
  if (offset + value.length > bytes.byteLength) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false;
  }
  return true;
}

function readSubBlocksEnd(bytes: Uint8Array, start: number): number {
  let offset = start;
  while (offset < bytes.byteLength) {
    const size = bytes[offset] ?? 0;
    offset += 1;
    if (size === 0) return offset;
    offset += size;
    if (offset > bytes.byteLength) {
      throw new MetadataSanitizationError("invalid-container", "gif");
    }
  }
  throw new MetadataSanitizationError("invalid-container", "gif");
}

function applicationIdentifier(bytes: Uint8Array, start: number): string {
  const size = bytes[start] ?? 0;
  if (size < 2) return "";
  let value = "";
  for (let index = 0; index < size; index += 1) {
    value += String.fromCharCode(bytes[start + 1 + index] ?? 0);
  }
  return value.replace(/\0/g, "");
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

export function stripGifMetadata(bytes: Uint8Array, options: SanitizeOptions = {}): Uint8Array {
  if (bytes.byteLength < 14) {
    throw new MetadataSanitizationError("unreadable", "gif");
  }
  if (!asciiAt(bytes, 0, "GIF87a") && !asciiAt(bytes, 0, "GIF89a")) {
    throw new MetadataSanitizationError("unreadable", "gif");
  }
  const packed = bytes[10] ?? 0;
  const globalColorTableSize = packed & 0x80 ? 3 * 2 ** ((packed & 0x07) + 1) : 0;
  let offset = 13 + globalColorTableSize;
  if (offset > bytes.byteLength) throw new MetadataSanitizationError("invalid-container", "gif");

  const output: Uint8Array[] = [bytes.subarray(0, offset)];

  while (offset < bytes.byteLength) {
    checkAbort(options.signal);
    const block = bytes[offset] ?? 0;

    if (block === 0x3b) {
      output.push(bytes.subarray(offset));
      break;
    }

    if (block === 0x2c) {
      if (offset + 10 > bytes.byteLength) {
        throw new MetadataSanitizationError("invalid-container", "gif");
      }
      const descriptorPacked = bytes[offset + 9] ?? 0;
      const localColorTableSize =
        descriptorPacked & 0x80 ? 3 * 2 ** ((descriptorPacked & 0x07) + 1) : 0;
      const dataStart = offset + 10 + localColorTableSize;
      const end = readSubBlocksEnd(bytes, dataStart + 1);
      output.push(bytes.subarray(offset, end));
      offset = end;
      continue;
    }

    if (block === 0x21) {
      const label = bytes[offset + 1];
      if (label === undefined) throw new MetadataSanitizationError("invalid-container", "gif");
      const end = readSubBlocksEnd(bytes, offset + 2);
      let keep = false;
      if (label === 0xf9 || label === 0x01) {
        keep = true;
      } else if (label === 0xff) {
        keep = LOOP_APPLICATIONS.has(applicationIdentifier(bytes, offset + 2));
      }
      if (keep) output.push(bytes.subarray(offset, end));
      offset = end;
      continue;
    }

    throw new MetadataSanitizationError("invalid-container", "gif");
  }

  return join(output);
}
