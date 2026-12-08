# Upload Metadata Sanitization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove identifying metadata from every SilverChat upload in the browser before the bytes reach Storage.

**Architecture:** A framework-agnostic `src/lib/metadata-sanitizer/` module detects formats by magic bytes and dispatches to lossless byte-level image/GIF strippers, a Mediabunny video/audio remux, a qpdf PDF rewrite, and an fflate OOXML/ODF rewrite. `prepareAndUpload` orchestrates it for chat/channel/story media and file attachments; avatar/background pipelines apply the same image/GIF pass to their final blobs.

**Tech Stack:** React 19, Vite 8, TypeScript, `mediabunny@1.66.5`, `qpdf-run@0.2.1`, `fflate@0.8.4`.

**Spec:** `docs/superpowers/specs/2026-12-07-upload-metadata-sanitization-design.md`

## Global Constraints

- Add only these dependencies, exact versions: `mediabunny@1.66.5` (MPL-2.0), `qpdf-run@0.2.1` (MIT wrapper / Apache-2.0 qpdf), `fflate@0.8.4` (MIT). No `ffmpeg.wasm`, no `pdf-lib`.
- No server-side sanitization and no database migration.
- No top-level unsupported file may be uploaded; no silent fallback to original bytes.
- Images/GIF: lossless byte-level removal; keep rendering-critical chunks and JPEG orientation.
- Video/audio: forced copy only, never transcode; `tags: {}`; preserve all video/audio tracks; drop unknown-codec timecode/telemetry tracks; block subtitles.
- PDF/OOXML/ODF: 25 MiB sanitizer cap; signed/encrypted files are blocked.
- Text-like files pass through as user content.
- Multi-file sends preflight the whole batch and block it if any file is unsupported.
- All repository artifacts are in English; user-facing strings are localized EN/ES through the existing i18n helpers.
- Commit at the end of the completed work turn, not per TDD step, per `AGENTS.md`.

## Review Focus

1. **iPhone MOV with timecode/telemetry:** must sanitize successfully and must not retain `gpmd`/GPS telemetry.
2. **Transparent PNG and rotated JPEG embedded in Office/PDF:** transparency and orientation must survive the whitelist.
3. **Near-50 MiB video on mobile:** must fail cleanly without OOM and without uploading the original.
4. **Mixed batch with one unsupported file:** must upload none of the files.
5. **GIF fast path:** comment/XMP must be removed without changing animation, loop, delays, or pixels.

---

## Task 1: Dependencies, types, and format detection

**Files:**
- Create: `src/lib/metadata-sanitizer/types.ts`
- Create: `src/lib/metadata-sanitizer/sniff.ts`
- Create: `src/lib/metadata-sanitizer/index.ts`
- Modify: `package.json`, `pnpm-lock.yaml`
- Modify: `src/routes/settings.about.tsx`
- Test: `tests/metadata-sanitizer.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type UploadKind = "image" | "video" | "audio" | "document" | "text" | "unknown";
  export type DetectedFormat =
    | "jpeg" | "png" | "webp" | "gif" | "bmp" | "tiff" | "avif" | "heic" | "svg"
    | "mp4" | "mov" | "webm" | "mkv" | "ogg" | "mp3" | "wav" | "flac" | "adts" | "mpeg-ts"
    | "pdf" | "docx" | "xlsx" | "pptx" | "docm" | "xlsm" | "pptm"
    | "odt" | "ods" | "odp" | "text" | "unknown";
  export interface SanitizeOptions { signal?: AbortSignal; onProgress?: (fraction: number) => void; }
  export interface SanitizerWarning { code: string; detail?: string; }
  export interface SanitizedFile { file: File; format: DetectedFormat; kind: UploadKind; durationSeconds?: number; warnings: SanitizerWarning[]; }
  export class MetadataUnsupportedError extends Error { readonly code: string; readonly format?: DetectedFormat; }
  export class MetadataSanitizationError extends Error { readonly code: string; readonly format?: DetectedFormat; }
  export class MetadataAbortError extends Error {}
  export function kindForFormat(format: DetectedFormat): UploadKind;
  export function assertSupportedForUpload(format: DetectedFormat): void;
  export async function detectUploadFormat(file: Blob): Promise<DetectedFormat>;
  ```

- [ ] **Step 1: Install the approved dependencies exactly**

Run: `pnpm add -E mediabunny@1.66.5 qpdf-run@0.2.1 fflate@0.8.4`
Expected: `package.json` lists the three exact versions; `pnpm-lock.yaml` updates; no install scripts run.

- [ ] **Step 2: Write the failing detection tests**

`tests/metadata-sanitizer.test.ts`:
- `detects JPEG/PNG/WebP/GIF magic bytes even when MIME is application/octet-stream`
- `detects MP4/MOV from ftyp, WebM/MKV from the EBML header, PDF from %PDF-, and ZIP subtypes from central-directory names`
- `classifies docx/xlsx/pptx and odt/ods/odp from ZIP entry names`
- `classifies UTF-8 HTML/JSON/source and Windows-1252 CSV as text`
- `returns unknown for NUL-bearing binary and for a generic ZIP archive`
- `assertSupportedForUpload throws MetadataUnsupportedError for archive/legacy OLE/AVI/WMV/FLV/EPUB and unknown`

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: FAIL because `src/lib/metadata-sanitizer/index.ts` does not exist.

- [ ] **Step 3: Implement `types.ts`, `sniff.ts`, and the public exports in `index.ts`**

Detection reads at most 64 bytes for magic numbers; ZIP subtypes read the end-of-central-directory and central-directory filenames without inflating. Text detection follows §6.3 of the spec (MIME/extension allowlist + UTF-8 no-NUL or Windows-1252 printable ratio). `assertSupportedForUpload` uses an explicit allowlist.

- [ ] **Step 4: Add Mediabunny, qpdf/qpdf-run, and fflate to the About license list**

Modify `src/routes/settings.about.tsx` with their upstream LICENSE links.

- [ ] **Step 5: Run the tests and the focused suite**

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: PASS.
Run: `pnpm test`
Expected: PASS (existing suite unaffected).

- [ ] **Step 6: Commit as part of the final work-turn commit**

---

## Task 2: Lossless image and GIF strippers

**Files:**
- Create: `src/lib/metadata-sanitizer/image-bytes.ts`
- Create: `src/lib/metadata-sanitizer/gif-bytes.ts`
- Test: `tests/metadata-sanitizer.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function stripImageMetadata(
    bytes: Uint8Array,
    format: "jpeg" | "png" | "webp" | "svg",
    options?: { keepOrientation?: boolean; signal?: AbortSignal },
  ): Uint8Array;
  export function stripGifMetadata(bytes: Uint8Array, options?: { signal?: AbortSignal }): Uint8Array;
  ```

- [ ] **Step 1: Write failing JPEG tests**

Construct a minimal JPEG with APP1 EXIF (GPS + Make + Model + DateTime + Orientation=6), APP13 IPTC, COM, and a valid scan. Assert:
- output has no APP1 except an orientation-only APP1, no APP13, no COM;
- SOF dimensions and scan bytes are unchanged;
- `keepOrientation` preserves Orientation=6; without it, no APP1 remains.

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: FAIL.

- [ ] **Step 2: Implement the JPEG whitelist parser**

Keep APP0, APP2 only with `ICC_PROFILE`, APP14 Adobe, and all non-APP/COM markers. Rebuild a minimal EXIF APP1 with only the orientation entry when requested. Never touch scan data.

- [ ] **Step 3: Write failing PNG/WebP tests**

- PNG with `tEXt`, `zTXt`, `iTXt`, `eXIf`, `tIME`, `tRNS`, `iCCP`, `IDAT`: text/eXIf/tIME/unknown chunks gone; `tRNS`/`iCCP`/`IHDR`/`IDAT`/`IEND` intact.
- WebP with `EXIF`, `XMP `, `ICCP`, `VP8X`, `ALPH`, `ANIM`: EXIF/XMP gone; ICCP/ALPH/ANIM intact; VP8X flags and RIFF size corrected.

- [ ] **Step 4: Implement the PNG and WebP whitelists**

PNG keeps only the rendering-critical chunk list in the spec and drops every other ancillary chunk. WebP keeps `VP8 `, `VP8L`, `VP8X`, `ALPH`, `ANIM`, `ANMF`, `ICCP`, drops `EXIF`/`XMP `/unknown, clears VP8X feature bits, and rewrites the RIFF size.

- [ ] **Step 5: Write failing GIF tests**

Build a 2-frame GIF with a Comment Extension, an XMP Application Extension, a NETSCAPE2.0 loop extension, and per-frame delays. Assert the output:
- has no comment/XMP/application blocks except NETSCAPE2.0;
- has the same frame count, delays, loop count, and decoded RGBA pixels.

- [ ] **Step 6: Implement the GIF block parser**

Walk the block stream; drop Comment and non-loop Application Extensions; copy every other block byte-for-byte.

- [ ] **Step 7: Run tests**

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: PASS.

---

## Task 3: Mediabunny video/audio remux

**Files:**
- Create: `src/lib/metadata-sanitizer/media-bytes.ts`
- Test: `tests/metadata-sanitizer.test.ts`
- Test: `tests/metadata-sanitizer-browser.mjs`

**Interfaces:**
- Consumes: `SanitizedFile`, `SanitizeOptions`, errors from Task 1.
- Produces:
  ```ts
  export async function sanitizeMediaFile(file: File, options?: SanitizeOptions): Promise<SanitizedFile>;
  ```

- [ ] **Step 1: Write the failing media tests**

Node tests for the pure MP4 time post-pass (Task 3 helper `zeroMp4Times(bytes): Uint8Array`) and WebM post-pass (`stripWebmMetadata(bytes): Uint8Array`):
- zeroed `mvhd`/`tkhd`/`mdhd` creation/modification fields;
- no `DateUTC` in WebM; muxing/writing app normalized to `SilverChat`;
- box sizes and playback structure unchanged.

Browser test:
- remux a generated 1-second MP4 carrying `udta` GPS/Make/Model and a timecode track;
- assert output has no `©xyz`/`©mak`/`©mod`, has the same duration/resolution/audio, and drops the unknown-codec track;
- a subtitle-track fixture throws `MetadataUnsupportedError`;
- a codec that cannot copy throws `MetadataSanitizationError` and never returns the original.

- [ ] **Step 2: Implement format mapping and output selection**

Use explicit input format singletons (`MP4`, `QTFF`, `WEBM`, `MATROSKA`, `MP3`, `WAVE`, `OGG`, `FLAC`, `ADTS`) and the output preference in the spec. Use `BufferTarget`, `tags: {}`, `copy: { mode: "forced" }`, `tracks: "all"`, and `fastStart: "in-memory"` for MP4.

- [ ] **Step 3: Implement the track policy and abort handling**

Block subtitle tracks. After `Conversion.init`, require `isValid`, require every known-codec video/audio track in `utilizedTracks`, allow unknown-codec drops as warnings, and block any discarded known-codec content track. On abort call `conversion.cancel()` and `input.dispose()`.

- [ ] **Step 4: Implement the MP4/WebM time post-pass**

Patch fixed offsets in MP4 boxes without changing lengths. Remove/normalize WebM Info elements. Run the post-pass on the final bytes and derive MIME, extension, and duration.

- [ ] **Step 5: Run tests**

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: PASS.
Run the browser suite per `AGENTS.md` (isolated Vite server + `node tests/metadata-sanitizer-browser.mjs`).
Expected: PASS.

---

## Task 4: PDF sanitizer with qpdf

**Files:**
- Create: `src/lib/metadata-sanitizer/pdf-bytes.ts`
- Test: `tests/metadata-sanitizer-browser.mjs`

**Interfaces:**
- Consumes: Task 1 types/errors.
- Produces:
  ```ts
  export async function sanitizePdfFile(file: File, options?: SanitizeOptions): Promise<SanitizedFile>;
  ```

- [ ] **Step 1: Write the failing browser PDF tests**

- PDF with `/Info` Author/Title/Creator and catalog XMP: output has no author/title strings and no XMP;
- page text and page count are unchanged;
- a PDF with `/ByteRange` + `/Type /Sig` throws `MetadataUnsupportedError`;
- an encrypted PDF throws `MetadataUnsupportedError`;
- a 26 MiB PDF throws before invoking qpdf.

- [ ] **Step 2: Implement the qpdf runner**

Lazy-import `qpdf-run`, resolve worker/js/wasm URLs with Vite `?url`, create the runner with `timeoutMs: 60_000`, run `--remove-info --remove-metadata --deterministic-id --`, map errors, and always `destroy()` in `finally`. Detect signatures with a byte scan before invoking qpdf.

- [ ] **Step 3: Run the browser suite**

Run: `node tests/metadata-sanitizer-browser.mjs`
Expected: PASS.

---

## Task 5: OOXML and ODF sanitizer with fflate

**Files:**
- Create: `src/lib/metadata-sanitizer/office-bytes.ts`
- Test: `tests/metadata-sanitizer.test.ts`

**Interfaces:**
- Consumes: Task 1 types/errors; Task 2 image/GIF strippers.
- Produces:
  ```ts
  export async function sanitizeOfficeFile(
    file: File,
    format: Extract<DetectedFormat, "docx" | "xlsx" | "pptx" | "docm" | "xlsm" | "pptm" | "odt" | "ods" | "odp">,
    options?: SanitizeOptions,
  ): Promise<SanitizedFile>;
  ```

- [ ] **Step 1: Write failing OOXML tests**

Build minimal ZIP packages in the test:
- DOCX with `docProps/core.xml` (creator/lastModifiedBy), `docProps/app.xml` (Company), `docProps/thumbnail.jpeg`, `_rels/.rels`, `[Content_Types].xml`, `word/document.xml` with `w:rsid*`, and `word/media/image1.jpeg` with EXIF. Assert the output drops all docProps parts/relationships/overrides/thumbnail, removes `w:rsid*`, strips the embedded JPEG EXIF, and keeps required parts.
- Same for XLSX and PPTX.
- `_xmlsignatures/` present → `MetadataUnsupportedError`.
- Invalid zip → `MetadataSanitizationError`.

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: FAIL.

- [ ] **Step 2: Implement the OOXML rewrite**

Unzip, remove parts, remove matching relationship/override elements with a small attribute-aware element remover (fail closed on unexpected structure), strip embedded images, strip `w:rsid*` from `word/*.xml`, and repack with `fflate.zipSync`.

- [ ] **Step 3: Write failing ODF tests**

ODT with `mimetype`, `meta.xml` (creator/date/generator), `Thumbnails/thumbnail.png`, `META-INF/manifest.xml`, and `Pictures/photo.jpeg`. Assert `meta.xml` is minimal, the thumbnail and manifest entry are gone, embedded image metadata is removed, `mimetype` is the first entry and stored uncompressed, and the package unzips.

- [ ] **Step 4: Implement the ODF rewrite**

Replace `meta.xml`, remove the thumbnail and its manifest entry, strip `Pictures/*`, and repack with `mimetype` first at level 0.

- [ ] **Step 5: Run tests**

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: PASS.

---

## Task 6: Integrate sanitization into upload pipelines

**Files:**
- Modify: `src/features/messages/lib/upload.ts`
- Modify: `src/lib/avatar-upload.ts`
- Modify: `src/lib/chat-background-upload.ts`
- Modify: `src/features/chat-settings/lib/groupAvatar.ts`
- Test: `tests/metadata-sanitizer.test.ts`

**Interfaces:**
- Consumes: Task 1 detection, Task 2 image/GIF strippers, Task 3 media, Task 4 PDF, Task 5 Office.
- Produces: `prepareAndUpload` uploads only sanitized bytes and derives `size_bytes`/`hash_sha256`/dimensions/duration/MIME from the sanitized file.

- [ ] **Step 1: Write failing integration tests**

With the Supabase/storage calls stubbed:
- a JPEG upload is compressed to WebP and then has no EXIF/XMP;
- a GIF fast-path upload has no comment/XMP and keeps frames;
- a video upload passes the sanitized file to `videoThumbnail`/hash/insert and uses the new duration/size;
- a DOCX and PDF upload call the document sanitizers;
- an unknown file throws before any `file_uploads` insert or Storage call;
- a sanitizer failure triggers `cleanupUploads` for any tracked rows.

- [ ] **Step 2: Wire `prepareAndUpload`**

Detect once; branch by kind; run the asset-specific processing before or after the existing compression as specified; compute metadata from the sanitized blob; keep the existing lifecycle and cleanup.

- [ ] **Step 3: Wire avatar/background/group-avatar paths**

Apply the image/GIF strip to the final blob immediately before `uploadToStorage`/`supabase.storage.upload`.

- [ ] **Step 4: Run tests**

Run: `node --experimental-strip-types --test tests/metadata-sanitizer.test.ts`
Expected: PASS.
Run: `pnpm test`
Expected: PASS.

---

## Task 7: UI, progress, batch preflight, and Privacy row

**Files:**
- Modify: `src/features/messages/components/MediaPreviewModal.tsx`
- Modify: `src/features/messages/components/ComposerAttachmentTray.tsx`
- Modify: `src/features/messages/hooks/useUploadProgress.ts`
- Modify: `src/features/messages/hooks/useComposerController.ts`
- Modify: `src/features/novedades/hooks/stories/useStoryCreator.ts`
- Modify: `src/routes/settings.privacy.tsx`
- Modify: i18n dictionaries used by these surfaces
- Test: `tests/metadata-sanitizer-browser.mjs`
- Test: `tests/metadata-sanitizer.test.ts` (pure preflight helper)

**Interfaces:**
- Produces:
  ```ts
  export type UploadStage = "sanitizing" | "uploading" | "idle";
  export async function preflightUploadBatch(files: File[]): Promise<{
    ok: boolean;
    unsupported: Array<{ file: File; reason: string }>;
  }>;
  ```

- [ ] **Step 1: Write failing preflight tests**

`preflightUploadBatch` returns `ok: false` when any file is unknown/unsupported and lists exactly those files. A supported mixed batch returns `ok: true`.

- [ ] **Step 2: Implement the preflight helper and use it before any send**

Call it at the start of `MediaPreviewModal.send` and `useComposerController.uploadAndSendIds`. If `ok` is false, set an inline error and return before any upload.

- [ ] **Step 3: Write failing UI tests**

Browser test asserts:
- the preview shows "Metadata is removed before sending." for a supported image;
- an unsupported file shows the inline error and Send is disabled;
- a mixed batch with one unsupported file uploads nothing;
- the sanitizing stage label appears before the upload percentage;
- Settings → Privacy shows the informational row in EN and ES.

- [ ] **Step 4: Implement the stage, preview note, errors, and Privacy row**

Extend the upload progress with a stage, pass it through `prepareAndUpload`, add localized strings, and add the non-interactive `settings.privacy` row.

- [ ] **Step 5: Run tests**

Run the browser suite and `pnpm test`.
Expected: PASS.

---

## Task 8: CSP, PWA, licenses, and end-to-end verification

**Files:**
- Modify: `netlify.toml`
- Modify: `vite.config.ts` only if the generated PWA precache includes sanitizer assets that should be lazy
- Verify: `src/routes/settings.about.tsx`
- Test: production build + browser suite

**Interfaces:** none.

- [ ] **Step 1: Add `'wasm-unsafe-eval'` to the report-only `script-src`**

Keep `worker-src 'self' blob:` and do not weaken any other directive.

- [ ] **Step 2: Verify production asset loading**

Run `pnpm build`. Confirm the qpdf worker/js/wasm and the Mediabunny chunk are emitted as same-origin hashed assets, the wasm is not pre-cached by the service worker, and the initial bundle does not include the lazy handlers.

- [ ] **Step 3: Run the full focused verification**

```bash
pnpm test
pnpm test:messages
pnpm test:chat-settings
pnpm test:novedades
pnpm typecheck
pnpm exec biome check src/lib/metadata-sanitizer tests/metadata-sanitizer.test.ts tests/metadata-sanitizer-browser.mjs
pnpm build
```
Expected: PASS. Run the browser suite against an isolated Vite server per `AGENTS.md`.

- [ ] **Step 4: End-to-end upload check**

With Staging, upload one file of each supported family through chat, channel, story, avatar, background, voice, and file attachment. Inspect the stored bytes (or the pre-upload `File`) for known marker strings (device names, GPS keys, author names, document properties). Clean up created fixtures.

- [ ] **Step 5: Final work-turn commit**

Stage only this task's files, inspect `git diff --stat` and `git log --oneline main..HEAD`, and commit with an English message.
