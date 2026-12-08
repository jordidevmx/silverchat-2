import { assertSupportedForUpload, detectUploadFormat } from "./sniff.ts";
import { type DetectedFormat, MetadataUnsupportedError } from "./types.ts";

export interface UploadPreflightFailure {
  file: File;
  format: DetectedFormat;
  reason: string;
}

export interface UploadPreflightResult {
  ok: boolean;
  unsupported: UploadPreflightFailure[];
}

export async function preflightUploadBatch(files: File[]): Promise<UploadPreflightResult> {
  const results = await Promise.all(
    files.map(async (file): Promise<UploadPreflightFailure | null> => {
      try {
        const format = await detectUploadFormat(file);
        assertSupportedForUpload(format);
        return null;
      } catch (error) {
        const unsupported =
          error instanceof MetadataUnsupportedError
            ? error
            : new MetadataUnsupportedError("unsupported-format");
        return {
          file,
          format: unsupported.format ?? "unknown",
          reason: unsupported.code,
        };
      }
    }),
  );
  const unsupported = results.filter((result): result is UploadPreflightFailure => result !== null);
  return { ok: unsupported.length === 0, unsupported };
}
