import {
  MetadataAbortError,
  MetadataSanitizationError,
  MetadataUnsupportedError,
  type SanitizedFile,
  type SanitizeOptions,
} from "./types.ts";

const MAX_PDF_BYTES = 25 * 1024 * 1024;

function containsAscii(bytes: Uint8Array, value: string): boolean {
  if (bytes.byteLength < value.length) return false;
  const needle = new TextEncoder().encode(value);
  outer: for (let index = 0; index <= bytes.byteLength - needle.byteLength; index += 1) {
    for (let offset = 0; offset < needle.byteLength; offset += 1) {
      if (bytes[index + offset] !== needle[offset]) continue outer;
    }
    return true;
  }
  return false;
}

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new MetadataAbortError();
}

async function loadQpdf() {
  const [runnerModule, workerModule, qpdfModule, wasmModule] = await Promise.all([
    import("qpdf-run"),
    import("qpdf-run/worker?url"),
    import("qpdf-run/qpdf.js?url"),
    import("qpdf-run/qpdf.wasm?url"),
  ]);
  return {
    createQpdfRunner: runnerModule.createQpdfRunner,
    workerUrl: workerModule.default,
    qpdfJsUrl: qpdfModule.default,
    wasmUrl: wasmModule.default,
  };
}

export async function sanitizePdfFile(
  file: File,
  options: SanitizeOptions = {},
): Promise<SanitizedFile> {
  checkAbort(options.signal);
  if (file.size > MAX_PDF_BYTES) {
    throw new MetadataUnsupportedError("too-large", "pdf");
  }

  const input = new Uint8Array(await file.arrayBuffer());
  if (containsAscii(input, "/ByteRange") && containsAscii(input, "/Sig")) {
    throw new MetadataUnsupportedError("signed", "pdf");
  }

  const { createQpdfRunner, workerUrl, qpdfJsUrl, wasmUrl } = await loadQpdf();
  const qpdf = await createQpdfRunner({
    workerUrl,
    qpdfJsUrl,
    wasmUrl,
    timeoutMs: 60_000,
  });

  let aborted = false;
  const onAbort = () => {
    aborted = true;
    void qpdf.destroy();
  };
  options.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const output = await qpdf.runOne({
      input,
      inputName: "input.pdf",
      outputName: "output.pdf",
      args: [
        "--remove-info",
        "--remove-metadata",
        "--deterministic-id",
        "--",
        "input.pdf",
        "output.pdf",
      ],
    });
    if (aborted || options.signal?.aborted) throw new MetadataAbortError();
    return {
      file: new File([new Uint8Array(output)], file.name || "document.pdf", {
        type: "application/pdf",
      }),
      format: "pdf",
      kind: "document",
      warnings: [],
    };
  } catch (error) {
    if (error instanceof MetadataAbortError) throw error;
    if (aborted || options.signal?.aborted) throw new MetadataAbortError();
    const message = String((error as { message?: unknown })?.message ?? error);
    if (/password|encrypt|encrypted/i.test(message)) {
      throw new MetadataUnsupportedError("encrypted", "pdf");
    }
    throw new MetadataSanitizationError("unreadable", "pdf", error);
  } finally {
    options.signal?.removeEventListener("abort", onAbort);
    await qpdf.destroy().catch(() => undefined);
  }
}
