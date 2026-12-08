# Upload Metadata Sanitization Design

**Date:** 2026-12-07
**Branch / Worktree:** `upload-metadata-sanitization` (`.worktrees/upload-metadata-sanitization`)
**Status:** Approved (owner selected the layered policy; dependencies approved)

---

## 1. Intent & Problem Statement

SilverChat presents itself as privacy-first messaging, but most attachments currently arrive with the metadata produced by the capturing device or authoring application. Depending on the format, that can include GPS coordinates, camera/phone make and model, serial numbers, capture timestamps, software names, author/company, document titles and comments, cover art, edit history, and embedded thumbnails. Recipients (and SilverChat's Storage backend) receive all of it.

The goal is to remove identifying metadata **in the browser, before the bytes are uploaded**, for every attachment surface in SilverChat. Metadata must never reach Supabase Storage, and the app must not silently send an uncleaned file when sanitization fails.

**Approved policy: layered.** Top-level supported formats are always sanitized. If a document contains embedded material that cannot be cleaned reliably (PDF image XObjects, Office EMF/WMF/SVG, PDF attachments), the document is still sent after its document-level metadata and supported embedded raster metadata are removed; the residual risk is documented in §12. Signed or encrypted documents are blocked because rewriting them would fail or silently invalidate their signatures. No server-side cleanup exists.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals

- Remove identifying metadata from all supported upload types before `uploadToStorage` is called.
- Cover every upload surface:
  - Direct/group/community chat messages (`chat-media`).
  - Channel posts (`channel-media`).
  - Stories / Estados (`story-media`).
  - Profile, group, channel, and community avatars (`avatars`).
  - Custom chat backgrounds (`chat-backgrounds`).
  - Voice notes.
  - Generic file attachments (`*/*` picker).
- Preserve the user-visible content exactly where possible:
  - No video/audio/GIF re-encode on the sanitization path.
  - Keep image orientation (EXIF orientation is already baked by the current WebP re-encode; document-embedded JPEGs keep only the orientation tag).
  - Keep playback, Office/PDF validity, and GIF animation.
- Remove non-tag identifiers that are cheap and safe to clear:
  - MP4/MOV `mvhd`/`tkhd`/`mdhd` creation and modification times.
  - WebM `DateUTC`, `MuxingApp`, and `WritingApp`.
  - Word `w:rsid*` revision-save identifiers.
- Keep the sanitizer client-side, cancellable, and offline-capable after its lazy chunks are cached. No server-side metadata pipeline.
- Keep the initial bundle small: load the heavy format handlers on demand.
- Add test coverage for each format family and for the upload integration.

### Non-Goals

- Server-side scanning, transcoding, or sanitization.
- Cracking encrypted PDFs or password-protected Office files.
- Malware/virus scanning or content moderation.
- End-to-end encryption of media.
- Stripping original filenames (`IMG_1234.HEIC`, `pasaporte-escaneado.pdf`). This is a real privacy leak but a separate product decision; see §12.
- Removing content that the user intentionally embedded inside a document (annotations, comments, form values, attachments). Only metadata is in scope.
- Sanitizing the text content of text-like files (author names, comments, HTML `<meta>` tags). Text is user content; see §6.3.

### Anti-Goals

- A silent upload when the top-level sanitization failed or was skipped.
- Re-encoding or degrading video/audio/GIF quality just to remove metadata.
- A 30–65 MB WebAssembly download on first use.
- Breaking playback, Office/PDF rendering, or GIF animation.
- Making the initial page load slower for users who never upload.

## 3. Current Behavior (Recon)

| Surface | Current processing | Metadata today |
| --- | --- | --- |
| Chat/channel/story photos (non-GIF) | `browser-image-compression` re-encodes to WebP via canvas (`prepareAndUpload`) | EXIF/GPS/XMP/IPTC removed; orientation baked |
| Chat/channel/story animated GIF | `modern-gif` re-encodes unless the fast path applies | **Fast path uploads the original bytes**, so GIF comments/XMP application blocks survive |
| Chat/channel/story video | `videoThumbnail` generates a canvas JPEG thumbnail; the video itself is uploaded byte-for-byte | **Full metadata survives** (GPS, device, creation date, chapters, etc.) |
| Voice notes | `MediaRecorder` blob uploaded as-is | Container tags / creation time may survive |
| Generic files (`*/*`) | Uploaded byte-for-byte | **Full metadata survives** (PDF Info/XMP, Office docProps, embedded image EXIF, etc.) |
| Profile avatars | `optimizeAvatar` → WebP; animated GIF re-encode | EXIF removed; GIF fast path can preserve metadata |
| Group/channel/community avatars | `saveGroupAvatar` uploads the already-processed WebP/GIF | Same as above |
| Chat backgrounds | Provider compresses to WebP; animated GIF fast path | Same as above |
| Thumbnails | Canvas JPEG | Already clean |

Relevant code:

- `src/features/messages/lib/upload.ts` — `prepareAndUpload`, `uploadToStorage`, `cleanupUploads`.
- `src/features/messages/lib/videoThumbnail.ts` — canvas thumbnail.
- `src/lib/gif-core.ts` / `src/lib/gif-processing.ts` — GIF inspection, fast path, re-encode.
- `src/lib/avatar-upload.ts` — avatar crop/compress/upload.
- `src/lib/chat-background-upload.ts` — background upload.
- `src/features/chat-settings/lib/groupAvatar.ts` — group/channel/community avatars.
- `src/features/messages/components/MediaPreviewModal.tsx` and `useComposerController.ts` — attachment selection/preview/send.
- Storage buckets are private; `chat-media`, `channel-media`, `story-media`, `avatars`, `chat-backgrounds`; default 50 MiB limit (`supabase/config.toml`), with GIF-specific ceilings in migration `20261126000000_gif_support.sql`.

## 4. Approaches Considered

1. **Approach A — Lightweight container parsers only**
   - Hand-write MP4/MOV/WebM/GIF metadata strippers; leave documents untouched or blocked.
   - *Trade-off:* Tiny, fast, no dependencies, but does not meet the "archivos" requirement and leaves exotic containers unsupported.

2. **Approach B — Broad client-side coverage (chosen by owner)**
   - Use a real media toolkit for video/audio remuxing and dedicated document sanitizers, all in the browser.
   - Original proposal mentioned `ffmpeg.wasm`; the tooling is refined below to avoid its 65 MB GPL core and memory footprint.
   - *Trade-off:* More code and three new dependencies, but covers video/audio and documents without server-side processing.

3. **Approach C — Server/Edge Function sanitization**
   - Upload first, then run ffmpeg/qpdf in a function and overwrite the object.
   - *Dropped:* the original metadata reaches the server and backups before cleanup, defeats the privacy promise, breaks offline uploads, and adds operational cost.

4. **Approach D — Phase 1 limited to images/GIF/audio, warn for video/documents**
   - *Dropped:* the owner chose broad coverage.

### Chosen tooling inside Approach B

| Need | Tool | Why |
| --- | --- | --- |
| Video/audio container rewrite | **Mediabunny** | Pure TypeScript, zero runtime deps, MPL-2.0, tree-shakable, streaming, supports MP4/MOV/WebM/MKV/Ogg/MP3/WAV/FLAC/etc., copy/transmux path (`-c copy` equivalent), and `tags: {}` removes descriptive metadata |
| PDF rewrite | **qpdf** via `qpdf-run` | `--remove-info --remove-metadata --deterministic-id` plus qpdf's default garbage collection removes document-level metadata without re-rendering or altering content |
| OOXML/ODF ZIP rewrite | **fflate** | Tiny, fast, MIT, in-browser zip read/write; lets us delete `docProps/*`/`meta.xml` and embedded thumbnails while preserving the package |
| Images/GIF | Existing `browser-image-compression`, `modern-gif`, plus new byte-level strippers | The current image path already re-encodes; a lossless byte-level pass guarantees no residual EXIF/XMP/IPTC and fixes the GIF fast path |

**Why not `ffmpeg.wasm`:** the official `@ffmpeg/core` prebuilt is GPL-2.0-or-later, ~65 MB unpacked, and memory-heavy on mobile. Mediabunny does the copy/transmux path needed here without re-encoding, under MPL-2.0, with a much smaller tree-shaken bundle. Meeting the same goal with less legal and runtime risk is the better implementation of the chosen approach.

## 5. Approved Dependencies

Owner approved these exact versions on 2026-12-07. Nothing else may be added by this task.

| Package | Pinned Version | License | Install Scripts | Provenance / Maintenance | Transitive Deps | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `mediabunny` | `1.66.5` (exact) | MPL-2.0 | None on install (`prepack` is maintainer-only) | npm SLSA provenance v1; published 2026-11-26; 11.9 MB unpacked before tree-shaking; active project | `@types/dom-webcodecs`, `@types/dom-mediacapture-transform` (types only) | Video/audio remux + metadata tag removal |
| `qpdf-run` | `0.2.1` (exact) | MIT wrapper; bundled qpdf is Apache-2.0 | None on install (`prepack` is maintainer-only) | No npm provenance attestation; published 2026-05-11; young wrapper around a mature qpdf wasm build. Pin exact and review the vendored binary at install time | None | PDF `--remove-info --remove-metadata` |
| `fflate` | `0.8.4` (exact) | MIT | None on install (`prepack` is maintainer-only) | No npm provenance attestation; widely used, zero runtime deps, ~8 KB core | None | OOXML/ODF package rewrite |

- Add `Mediabunny`, `qpdf` / `qpdf-run`, and `fflate` to the open-source license list in `src/routes/settings.about.tsx`.
- Do **not** add `ffmpeg.wasm` or `pdf-lib`.
- `qpdf-run` is the only young package. If it fails verification during implementation, the fallback is to vendor a pinned qpdf wasm build under `public/qpdf/` and call it through a small worker; that is a larger, more manual change. A `pdf-lib`-only fallback is not recommended because pdf-lib does not garbage-collect orphaned objects and can leave removed metadata bytes in the output.

## 6. Architecture & Detailed Design

### 6.1 Module layout

Create a framework-agnostic, Supabase-free module under `src/lib/metadata-sanitizer/`:

```
src/lib/metadata-sanitizer/
  index.ts          // public dispatcher + result types
  types.ts          // FormatKind, SanitizedUpload, errors, options
  sniff.ts          // magic-byte detection + text heuristic
  image-bytes.ts    // JPEG/PNG/WebP/SVG byte-level strippers
  gif-bytes.ts      // GIF block-level stripper (lossless)
  media-bytes.ts    // Mediabunny video/audio remux (lazy import)
  pdf-bytes.ts      // qpdf-run wrapper (lazy import)
  office-bytes.ts   // OOXML/ODF zip rewriting (lazy import fflate)
```

Rules:

- No React, no Supabase, no UI imports. The module receives bytes/`File` and returns a `File`.
- Heavy dependencies are loaded with `await import(...)` only when that format is actually processed.
- All functions accept an `AbortSignal` and throw a typed error on failure.
- Pure byte/zip helpers must be importable by Node tests (`node --experimental-strip-types --test`) without Vite query suffixes.

### 6.2 Detection

`detectUploadFormat(file)` reads the first ~64 bytes (and the ZIP central directory for archives) and returns:

- `jpeg`, `png`, `webp`, `gif`, `avif/heic`, `svg`, `bmp`, `tiff`
- `mp4/mov`, `webm/mkv`, `ogg`, `mp3`, `wav`, `flac`, `adts`, `mpeg-ts`
- `pdf`
- `ooxml` (`docx`, `xlsx`, `pptx`, `docm`, `xlsm`, `pptm`) when the ZIP contains `word/`, `xl/`, or `ppt/`
- `odf` (`odt`, `ods`, `odp`) when the ZIP contains `mimetype` + `content.xml`
- `text` for decodable text-like content (see §6.3)
- `unknown` for everything else

Magic bytes win over `file.type` and the extension. This fixes "octet-stream" files and prevents a renamed `.zip` from being treated as a safe image. ZIP subtype detection reads the central directory names without inflating the archive.

The detector drives `prepareAndUpload`'s `type` and sanitization. The preview/story acceptance checks keep their existing MIME-based classification in v1; an `application/octet-stream` video may preview as a file tile but is still detected and sanitized correctly at upload time. Replacing the async preview classification is a follow-up, not part of this task.

### 6.3 Sanitizers

#### Images (JPEG/PNG/WebP) — lossless byte-level pass, privacy whitelist

Use a whitelist, not "drop the known bad things":

- **JPEG**:
  - Keep: SOI, APP0 (JFIF), APP2 only when it is an `ICC_PROFILE`, APP14 (Adobe color transform), DQT, SOF, DHT, DRI, SOS, scan data, EOI.
  - Drop: every other APPn segment (APP1 EXIF/XMP, APP3–APP13 maker notes/GPS/IPTC, APP15), every COM comment.
  - Orientation: if a dropped APP1 contains an EXIF Orientation tag, rebuild a minimal APP1 containing **only** the Orientation entry. This preserves portrait/landscape display for document-embedded JPEGs while dropping GPS/device/date/software. If the EXIF is malformed, drop the whole APP1.
  - Preserve byte-for-byte everything after the last dropped segment so entropy-coded scan data is never touched.
- **PNG**:
  - Keep only rendering-critical standard chunks: `IHDR`, `PLTE`, `IDAT`, `IEND`, `tRNS`, `gAMA`, `cHRM`, `sRGB`, `iCCP`, `sBIT`, `bKGD`, `pHYs`, `sPLT`, `acTL`, `fcTL`, `fdAT`, `cICP`, `mDCv`, `cLLi`.
  - Drop every other ancillary chunk, including `eXIf`, `tEXt`, `zTXt`, `iTXt`, `tIME`, `oFFs`, `pCAL`, `sCAL`, and unknown private chunks.
  - Update nothing: PNG chunk lengths are self-describing; removing whole chunks keeps the file valid.
- **WebP**:
  - Keep `VP8 `, `VP8L`, `VP8X`, `ALPH`, `ANIM`, `ANMF`, and `ICCP`.
  - Drop `EXIF`, `XMP `, and unknown chunks.
  - Clear the EXIF/XMP bits in the `VP8X` feature flags and update the RIFF size. Preserve animation.
- **SVG**: remove `<metadata>…</metadata>` elements and XML comments. This is used for SVGs **embedded inside Office documents**, not as a top-level upload surface. The existing image pipeline rasterizes `image/svg+xml` uploads to WebP, so there is no separate SVG-as-file surface in v1.
- **BMP/TIFF/AVIF/HEIC**: no safe lossless generic stripper. Chat images of these types already go through the existing canvas → WebP path, which is the guarantee. If they appear as an embedded image in a document and cannot be parsed, leave the bytes and record an internal `warnings` entry (see §6.3 "Layered policy semantics").

#### GIF — lossless block pass

- Parse the GIF header, logical screen descriptor, and block stream.
- Drop Comment Extension (`0x21 0xFE`) and XMP Application Extension (`0x21 0xFF`, `XMP DataXMP`).
- Drop all other Application Extensions except `NETSCAPE2.0` / `ANIMEXTS1.0` (looping), so software-identifying blocks do not survive.
- Keep Graphic Control, Plain Text, image descriptors, local/global color tables, LZW data, and the trailer exactly as-is.
- This makes the existing fast path safe without re-encoding, and the pass is also applied after `modern-gif` re-encoding.

#### Video & audio — Mediabunny remux

- Lazy `import("mediabunny")`.
- Input formats: `MP4`, `QTFF` (MOV), `WEBM`, `MATROSKA` (MKV), plus audio-only `MP3`, `WAVE`, `OGG`, `FLAC`, `ADTS` for file attachments and voice notes.
- Video output preference:
  1. For MP4/QTFF/MPEG-TS input: `Mp4OutputFormat` with `fastStart: "in-memory"`.
  2. For WebM/MKV input: `WebMOutputFormat` first (preserves WebM-native codecs), then MP4 if WebM cannot contain them.
  3. If no output can copy all content tracks, block the send with a clear codec/container error.
- Audio output: keep the same family as the input (`WebMOutputFormat`, `Mp4OutputFormat`, `Mp3OutputFormat`, `WavOutputFormat`, `OggOutputFormat`, `FlacOutputFormat`), so voice-note playback behavior is unchanged. ADTS (`.aac`) maps to MP4/M4A.
- Conversion options:
  - `tags: {}` — remove all descriptive metadata (title, artist, comment, cover art, attached files, location tags).
  - `copy: { mode: "forced" }` — never transcode; sanitization must not degrade quality.
  - `tracks: "all"` — preserve multiple audio/video tracks; do not silently discard content.
  - Keep default transformation metadata so rotation is preserved without re-encoding.
- **Track policy** (settled after builder review):
  - Subtitle tracks are not readable by Mediabunny and would be dropped. If `input.getTracks()` reports any subtitle track, block with a "remove subtitles first" message instead of losing content.
  - Every input **video** and **audio** track with a recognized codec (`track.getCodec() !== null`) must appear in `conversion.utilizedTracks`. If one is discarded, block.
  - Tracks with an unknown codec (`getCodec() === null`) are treated as timecode/telemetry/metadata payloads and may be dropped deliberately; this is how iPhone timecode and action-cam GPS telemetry disappear. Record the drop in `warnings` for diagnostics.
  - Chapters and container metadata are not carried into the new container; this is intentional.
- Guardrails after `Conversion.init`:
  - `conversion.isValid` must be true.
  - Apply the track policy above.
- Output target: `BufferTarget` (Mediabunny documents <100 MB as suitable). Build the output `File` with the correct MIME and extension:
  - `.mov` → `.mp4`, `.mkv` → `.webm` / `.mp4`, audio keeps `.webm`/`.m4a`/`.mp3`/`.wav`/`.ogg`/`.flac`.
- **Container time post-pass**:
  - MP4/MOV output: zero the creation/modification time fields in `mvhd`, `tkhd`, and `mdhd` boxes (fixed 32-bit fields; no length changes).
  - WebM output: remove/normalize `DateUTC`; if the muxer emits `MuxingApp`/`WritingApp`, set them to `"SilverChat"`.
  - The post-pass runs on the final `Uint8Array` and is covered by tests.
- Return the sanitized `File` plus a recomputed `durationSeconds` and container MIME. The thumbnail and DB metadata must be derived from the sanitized file.

#### PDF — qpdf

- Lazy `import("qpdf-run")`.
- Run with:
  - `--remove-info` (removes the `/Info` dictionary: Author, Creator, Producer, Title, Subject, Keywords, dates).
  - `--remove-metadata` (removes the catalog `/Metadata` XMP stream).
  - `--deterministic-id` (avoids a time-randomized trailer `/ID` that acts as a fingerprint).
  - qpdf's default rewrite drops unreferenced objects, so deleted metadata does not remain as orphan bytes.
- Do not linearize or recompress content; qpdf preserves the document.
- Failure modes → block with a clear message:
  - Encrypted PDFs (no password) — qpdf fails.
  - Corrupt/unreadable PDFs.
  - qpdf timeout (set a 60 s worker timeout).
- Detect digital signatures (`/ByteRange` + `/Type /Sig`) before rewriting; qpdf would invalidate them. Block signed PDFs with "remove the signature first" instead of silently breaking it.
- Known limitations: image XObjects inside the PDF may retain their own EXIF/XMP, `/PieceInfo` and page `/LastModified` are not guaranteed to be removed, and PDF attachments are preserved. These are part of the approved layered policy and are documented in §12.

#### OOXML (`docx`, `xlsx`, `pptx`, and macro variants) — fflate

- Lazy `import("fflate")`.
- Unzip the package.
- Remove:
  - `docProps/core.xml`
  - `docProps/app.xml`
  - `docProps/custom.xml`
  - `docProps/thumbnail.*`
- Remove their `<Relationship>` entries from `_rels/.rels` and their `<Override>` entries from `[Content_Types].xml` using a small, attribute-aware XML element remover. If the expected structure is not found, fail closed rather than writing a corrupt package.
- Strip metadata from every image under `word/media/`, `xl/media/`, `ppt/media/` with the image/GIF byte-level strippers (JPEG orientation preserved).
- Strip `w:rsid*` attributes and `<w:rsid …/>` elements from `word/*.xml` to remove revision-save identifiers.
- Reject/fail closed if `_xmlsignatures/` is present: rewriting invalidates document signatures.
- Repack with `fflate.zipSync` at default compression; preserve entry names and contents. Office tolerates `docProps` being absent, so no placeholder parts are needed.

#### ODF (`odt`, `ods`, `odp`) — fflate

- Replace `meta.xml` with a minimal valid `office:document-meta` document containing an empty `<office:meta/>` (no creator, dates, generator, user-defined fields).
- Remove `Thumbnails/thumbnail.png` and its manifest entry in `META-INF/manifest.xml`.
- Strip metadata from images under `Pictures/`.
- Rezip with `mimetype` as the first entry and stored (no compression), as required by ODF. If that cannot be guaranteed, block ODF rather than risk an invalid file.

#### Text-like files

- Pass through unchanged; text content is user content, not container metadata.
- Classify as text when:
  - MIME is `text/*`, `application/json`, `application/xml`, `application/javascript`, `application/x-yaml`, or a known source-file MIME; or
  - the extension is in a text allowlist (`txt`, `csv`, `md`, `markdown`, `json`, `xml`, `html`, `htm`, `css`, `js`, `ts`, `tsx`, `jsx`, `yaml`, `yml`, `log`, `sql`, `sh`, `py`, `rb`, `go`, `rs`, `java`, `c`, `h`, `cpp`, `hpp`); and
  - the first 8 KB decode as UTF-8 without NUL bytes, or decode as Windows-1252 with a printable-byte ratio ≥ 0.9.
- HTML/XML author `<meta>` tags and comments remain as content. This is an explicit, documented boundary.

#### Unknown and blocked formats

- Unknown/unsupported formats (ZIP archives, executables, legacy OLE `.doc/.xls/.ppt`, `.msg`, `.eml`, 3GP/AVI/WMV/FLV/EPUB, etc.) are **blocked** with an actionable message. No silent "send anyway" escape hatch.
- `assertSupportedForUpload` returns a stable reason code so the UI can explain what to convert to.

#### Layered policy semantics

- `SanitizedFile.warnings` is diagnostic, not a user-facing per-file consent flow. It records cases such as "unsupported embedded vector image left untouched", "PDF embedded image metadata not inspected", or "unknown-codec track dropped". Tests assert the warning codes.
- Top-level sanitization failures still throw and block the upload.
- Signed/encrypted files throw and block; they are not handled by the layered policy.

### 6.4 Integration points

#### `prepareAndUpload` (`src/features/messages/lib/upload.ts`)

1. Detect the format with `detectUploadFormat(file)` (magic bytes first).
2. Branch:
   - **Image (non-GIF):** keep the existing WebP compression, then run `stripImageFile` on the resulting WebP as a final guarantee.
   - **GIF:** run the GIF stripper on the input before the existing fast path/re-encode, then again on the output if the pipeline re-encoded.
   - **Video:** `sanitizeMediaFile(file)` → use the sanitized file for `videoThumbnail`, hashing, and upload.
   - **Audio:** `sanitizeMediaFile(file)` → upload.
   - **PDF / OOXML / ODF:** `sanitizeOfficeFile(file)` / `sanitizePdfFile(file)` → upload.
   - **Text:** pass through.
   - **Unknown:** throw `MetadataUnsupportedError` before any DB row or Storage write.
3. Compute `size_bytes`, `hash_sha256`, `width`, `height`, `duration_seconds`, MIME, and `original_filename` from the sanitized file.
4. Keep the existing `file_uploads` lifecycle (`pending → uploading → completed`) and cleanup exactly as-is.

#### Avatar / background / group-avatar pipelines

- After the existing crop/compress/GIF processing, call `stripImageFile` / the GIF stripper on the final blob before upload.
- This is cheap (the output is already WebP/GIF) and closes the GIF fast-path hole.
- No DB or bucket changes.

#### UI

- `MediaPreviewModal` and the attachment tray show a short note when a supported attachment is selected: "Metadata is removed before sending." / "Los metadatos se eliminan antes de enviar."
- During send, show a two-phase status:
  - "Removing metadata…" / "Eliminando metadatos…" while sanitizing.
  - Then the existing percentage/progress bar during upload.
- For unsupported types, show an inline error before send and disable the send action:
  "Metadata can't be removed from this file type. Convert it to PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, image, audio, or video."
- **Batch preflight:** before a multi-file send starts, detect every file in the batch. If any is unsupported or fails preflight, block the whole batch and show the offending file(s). Never send the supported subset and leave a partial batch.
- Add an informational row under Settings → Privacy: "File metadata" → "Removed automatically". Non-interactive; no toggle.
- All new user-facing strings go through the existing `say(en, es)` / i18n dictionaries.

#### Progress & cancellation

- Extend the internal upload callback with a stage (`"sanitizing" | "uploading"`) or a separate `onStage` callback. Existing callers that only need a percentage continue to work.
- Map Mediabunny `conversion.onProgress` to the sanitizing stage; qpdf/fflate show an indeterminate spinner.
- Pass the existing `AbortSignal` through:
  - Mediabunny: call `conversion.cancel()` and `input.dispose()` on abort.
  - qpdf: terminate/destroy the worker on abort; the wrapper has a timeout but no native abort.
  - Byte-level parsers/zip: check `signal.throwIfAborted()` between chunks/entries.
- If sanitization is cancelled, no DB row or Storage object is created.

### 6.5 Limits and memory

- Reuse the existing 50 MiB bucket ceiling.
- Add sanitizer preflight limits:
  - Images/GIF: existing surface limits.
  - Video/audio: 50 MiB (same as bucket).
  - PDF/OOXML/ODF: 25 MiB, to keep qpdf/fflate memory bounded on mobile; larger documents get a clear error.
- Mediabunny uses `BufferTarget`; peak memory is roughly input + output + parser overhead. Treat `RangeError`/OOM as a sanitization failure, not a fallback.
- qpdf runs inside its Web Worker; destroy the runner after each file so MEMFS memory is released.
- Do not precache the qpdf `.wasm` in the PWA. Vite's current `globPatterns` excludes `.wasm`; verify the generated service worker does not pull in the large asset. Exclude on-demand sanitizer chunks if the install size grows noticeably.

### 6.6 CSP / build

- Add `'wasm-unsafe-eval'` to the report-only `script-src` in `netlify.toml` for the qpdf WebAssembly module. Keep the existing `worker-src 'self' blob:`.
- Resolve qpdf assets through the package's documented subpaths with Vite `?url` imports (`qpdf-run/worker`, `qpdf-run/qpdf.js`, `qpdf-run/qpdf.wasm`) so they are emitted as hashed same-origin assets. Verify in a production build that the worker can locate the wasm file.
- Dynamic imports keep Mediabunny/qpdf/fflate out of the initial bundle. Measure the production bundle; the expected additions are roughly:
  - Mediabunny: tens to low hundreds of KB gzipped after tree-shaking, depending on formats included.
  - qpdf wasm: ~1–2 MB, loaded only for PDFs.
  - fflate: ~10–20 KB.
- If Vite cannot resolve a package subpath asset, copy the three qpdf files to `public/qpdf/` via a small build script; do not load them from a CDN (privacy and CSP).

## 7. Error Model

New typed errors (in `types.ts`):

- `MetadataUnsupportedError` — format cannot be sanitized (unknown, archive, legacy OLE, encrypted, signed, subtitles).
- `MetadataSanitizationError` — supported format but processing failed (corrupt, invalid container, codec not copyable, timeout, OOM).
- `MetadataAbortError` — caller aborted.

Each error carries a stable `code` and optional `format`, so the UI can map to localized messages. The pipeline must not catch and continue: any top-level error aborts the upload and triggers the existing cleanup for any rows created earlier.

## 8. Data Integrity

- The uploaded bytes, `size_bytes`, `mime_type`, and hash are computed **after** sanitization.
- Video width/height/duration come from the sanitized file (thumbnail metadata or Mediabunny).
- Audio duration comes from Mediabunny when available; otherwise the recorder-provided duration is kept.
- File extensions are normalized to the output container (`IMG_1234.MOV` → `IMG_1234.mp4`); `original_filename` reflects the sanitized name.
- The sanitizer does not touch Storage paths, RLS, signed-URL policy, or the DB schema. No migration is needed.

## 9. Testing & Verification

### Unit tests (Node, `pnpm test`)

- `tests/metadata-sanitizer.test.ts`
  - JPEG: construct/obtain a JPEG with EXIF GPS, Make/Model, DateTime, and Orientation; assert all markers are gone except a minimal Orientation tag; assert width/height decode.
  - PNG: text/eXIf/tIME chunks removed; `tRNS`, `iCCP`, `IHDR/IDAT/IEND` intact.
  - WebP: EXIF/XMP chunks removed; VP8X flags and RIFF size corrected; image still decodes.
  - GIF: comment + XMP application extension removed; frame count, delays, loop count, and pixels unchanged.
  - MP4/MOV: small fixture with `udta` GPS/device tags; assert the output has no `©xyz`, `©mak`, `©mod`, or XMP UUID box and still has the same duration/resolution/audio.
  - WebM: `Tags`/`DateUTC` removed; duration/tracks preserved.
  - PDF: Info + XMP removed; pages/text still readable; orphan metadata bytes absent.
  - DOCX/XLSX/PPTX: `docProps` parts, relationships, overrides, and thumbnails removed; package still opens (validate required parts and zip integrity); embedded JPEG EXIF removed while orientation retained; `w:rsid*` removed.
  - ODF: `meta.xml` minimal; thumbnail removed; `mimetype` first/uncompressed; package valid.
  - Text: HTML/JSON/UTF-8 and Windows-1252 samples classified as text and pass through; NUL-bearing binary is not.
  - Unsupported: ZIP/legacy OLE/AVI/WMV/FLV/EPUB throw `MetadataUnsupportedError`.
  - Abort: aborted signal throws `MetadataAbortError` without producing output.

### Browser tests (`tests/metadata-sanitizer-browser.mjs`)

- Use the existing Playwright harness to run the real modules in Chrome:
  - Remux a short generated MP4 with canvas + Mediabunny; verify the sanitized video plays (`<video>` loadedmetadata) with the same duration/resolution and no metadata markers.
  - Verify a DOCX/ODF package reopens (unzip + required entries).
  - Verify qpdf loads from the production asset path and produces a valid PDF.
  - Verify cancellation stops the conversion and cleans up rows.
  - Verify a mixed batch with one unsupported file does not upload any file.

### Regression

- Run the existing image/GIF/avatar/background/message browser suites.
- Re-run `pnpm test`, `pnpm test:messages`, `pnpm test:chat-settings`, `pnpm test:novedades`.
- Run `pnpm build`, `pnpm typecheck`, and `pnpm exec biome check` on changed files.
- Verify the production CSP reports no `wasm-unsafe-eval` violations and the PWA precache size is acceptable.

## 10. Rollout

- No feature flag: the feature is always on, matching the "automatically" requirement.
- Ship in one branch; no DB migration and no server deployment.
- Deploy preview is enough for initial verification. Staging/production Storage is not touched by unit/browser tests unless the test explicitly uploads; clean up fixtures.

## 11. Files Expected to Change

- New: `src/lib/metadata-sanitizer/*` (8 files).
- New: `tests/metadata-sanitizer.test.ts`, `tests/metadata-sanitizer-browser.mjs`.
- Modified: `src/features/messages/lib/upload.ts` (orchestration).
- Modified: `src/lib/avatar-upload.ts`, `src/lib/chat-background-upload.ts`, `src/features/chat-settings/lib/groupAvatar.ts` (final image/GIF strip).
- Modified: `src/features/messages/components/MediaPreviewModal.tsx`, `ComposerAttachmentTray.tsx`, `useUploadProgress.ts`, `useComposerController.ts` (stage/progress/error/preflight).
- Modified: `src/routes/settings.privacy.tsx`, i18n dictionaries (informational row and new strings).
- Modified: `src/routes/settings.about.tsx` (licenses).
- Modified: `package.json`, `pnpm-lock.yaml`.
- Modified: `netlify.toml` (CSP `wasm-unsafe-eval`), possibly `vite.config.ts` (PWA ignore list).

## 12. Known Limitations (Approved Layered Policy)

- **Original filenames** are still stored and shown; a file named `pasaporte-escaneado.pdf` still discloses its subject. A follow-up can neutralize media filenames while preserving document names.
- **PDF embedded images and attachments** may retain their own metadata; only document-level Info/XMP is removed. `/PieceInfo` and page `/LastModified` are not guaranteed.
- **OOXML embedded EMF/WMF/SVG** images may retain author/software metadata; JPEG/PNG/WebP/GIF media are stripped.
- **Legacy OLE** `.doc/.xls/.ppt` and archives are blocked, not sanitized.
- **Encrypted or digitally signed** PDFs/Office files are blocked.
- **Codecs/containers** that cannot be copied to MP4 or WebM (e.g. some ProRes/AV1/HEVC combinations) are blocked rather than transcoded.
- **HEIC/AVIF** decoding depends on the browser; when used as chat images they follow the existing canvas path and may fail on unsupported browsers.
- **Text content** (HTML `<meta>` author tags, XML, JSON, source comments) is not inspected; it is delivered as user content.
- The sanitization is client-side only; a modified client could upload unsanitized bytes. This is a client-trust boundary, not a server-enforced guarantee.

## 13. Approval Record

- 2026-12-07: Owner chose **Approach B**, then selected the **layered** residual-risk policy and approved all technical calls and dependencies listed above.
- 2026-12-07: Builder review completed; its questions were resolved by the layered policy, the track policy, the image whitelist, the text boundary, the batch preflight, and the format matrix in §6.
- No open product questions remain for this task.
