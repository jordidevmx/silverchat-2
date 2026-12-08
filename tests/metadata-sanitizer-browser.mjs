// Real Chromium + Vite verification for video/audio metadata sanitization.
// Requires ffmpeg on PATH (already required by tests/novedades-browser.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchBrowser } from "./lib/browser.mjs";

const baseUrl = process.env.TEST_BASE_URL ?? process.env.UI_BASE_URL ?? "http://127.0.0.1:5173";
const directory = mkdtempSync(join(tmpdir(), "silverchat-metadata-"));
const fixtures = {};

function encodeFixture(name, args) {
  const path = join(directory, name);
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args, path], {
    stdio: "pipe",
  });
  return {
    name,
    type: name.endsWith(".mp4")
      ? "video/mp4"
      : name.endsWith(".m4a")
        ? "audio/mp4"
        : name.endsWith(".png")
          ? "image/png"
          : "video/webm",
    data: readFileSync(path).toString("base64"),
  };
}

function makeMinimalPdf(signed = false) {
  const content = "BT /F1 12 Tf 72 120 Td (Hello SilverChat) Tj ET\n";
  const xmp = "<?xpacket?><x:xmpmeta><dc:creator>SecretAuthor</dc:creator></x:xmpmeta>\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Metadata 5 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
    `<< /Type /Metadata /Subtype /XML /Length ${Buffer.byteLength(xmp)} >>\nstream\n${xmp}endstream`,
    `<< /Author (SecretAuthor) /Title (SecretTitle) /Creator (SecretCreator) /Producer (SecretProducer)${
      signed ? " /ByteRange [0 1 2 3] /Type /Sig" : ""
    } >>`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "binary");
}

try {
  fixtures.mp4 = encodeFixture("fixture.mp4", [
    "-f",
    "lavfi",
    "-i",
    "color=c=red:s=320x240:d=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-metadata",
    "title=SecretTitle",
    "-metadata",
    "artist=SecretArtist",
    "-metadata",
    "location=+37.7749-122.4194/",
    "-metadata",
    "make=SecretCam",
    "-metadata",
    "model=TestPhone",
    "-timecode",
    "01:00:00:00",
    "-movflags",
    "+faststart",
  ]);
  fixtures.m4a = encodeFixture("fixture.m4a", [
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=0.5",
    "-c:a",
    "aac",
    "-metadata",
    "artist=SecretArtist",
  ]);
  fixtures.webm = encodeFixture("fixture.webm", [
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=320x240:d=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-c:v",
    "libvpx",
    "-deadline",
    "realtime",
    "-c:a",
    "libopus",
    "-metadata",
    "title=SecretTitle",
    "-metadata",
    "artist=SecretArtist",
  ]);

  const srtPath = join(directory, "subs.srt");
  writeFileSync(srtPath, "1\n00:00:00,000 --> 00:00:00,900\nHello\n");
  fixtures.mp4Subs = encodeFixture("fixture-subs.mp4", [
    "-f",
    "lavfi",
    "-i",
    "color=c=red:s=320x240:d=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-i",
    srtPath,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:s",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-c:s",
    "mov_text",
    "-movflags",
    "+faststart",
  ]);
  fixtures.webmSubs = encodeFixture("fixture-subs.webm", [
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=320x240:d=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-i",
    srtPath,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:s",
    "-c:v",
    "libvpx",
    "-deadline",
    "realtime",
    "-c:a",
    "libopus",
    "-c:s",
    "webvtt",
  ]);
  fixtures.png = encodeFixture("fixture.png", [
    "-f",
    "lavfi",
    "-i",
    "color=c=green:s=2x2:d=1",
    "-frames:v",
    "1",
  ]);
  fixtures.pdf = {
    name: "fixture.pdf",
    type: "application/pdf",
    data: makeMinimalPdf(false).toString("base64"),
  };
  fixtures.pdfSigned = {
    name: "fixture-signed.pdf",
    type: "application/pdf",
    data: makeMinimalPdf(true).toString("base64"),
  };

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`${baseUrl}/auth`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const results = await page.evaluate(async (payload) => {
      const module = await import("/src/lib/metadata-sanitizer/index.ts");
      const toBytes = (base64) =>
        Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const toFile = (fixture) =>
        new File([toBytes(fixture.data)], fixture.name, { type: fixture.type });
      const describeVideo = async (file) => {
        const url = URL.createObjectURL(file);
        try {
          const video = document.createElement("video");
          video.preload = "metadata";
          video.src = url;
          await new Promise((resolve, reject) => {
            video.onloadedmetadata = resolve;
            video.onerror = () => reject(new Error("video metadata failed"));
          });
          return {
            duration: video.duration,
            width: video.videoWidth,
            height: video.videoHeight,
          };
        } finally {
          URL.revokeObjectURL(url);
        }
      };

      const output = {};
      const mediaFixtures = {
        mp4: payload.mp4,
        m4a: payload.m4a,
        webm: payload.webm,
      };
      for (const [key, fixture] of Object.entries(mediaFixtures)) {
        const result = await module.sanitizeMediaFile(toFile(fixture));
        const bytes = new Uint8Array(await result.file.arrayBuffer());
        const text = new TextDecoder("windows-1252").decode(bytes);
        output[key] = {
          kind: result.kind,
          name: result.file.name,
          mime: result.file.type,
          size: result.file.size,
          durationSeconds: result.durationSeconds,
          warnings: result.warnings,
          flags: {
            title: text.includes("SecretTitle"),
            artist: text.includes("SecretArtist"),
            make: text.includes("SecretCam"),
            model: text.includes("TestPhone"),
            location: text.includes("+37.7749"),
            mediabunny: text.includes("Mediabunny"),
          },
          header: [...bytes.subarray(0, 12)],
          meta: result.kind === "video" ? await describeVideo(result.file) : null,
        };
      }

      const pdf = await module.sanitizePdfFile(toFile(payload.pdf));
      const pdfBytes = new Uint8Array(await pdf.file.arrayBuffer());
      const pdfText = new TextDecoder("windows-1252").decode(pdfBytes);
      output.pdf = {
        kind: pdf.kind,
        name: pdf.file.name,
        mime: pdf.file.type,
        flags: {
          author: pdfText.includes("SecretAuthor"),
          title: pdfText.includes("SecretTitle"),
          creator: pdfText.includes("SecretCreator"),
          producer: pdfText.includes("SecretProducer"),
          xmp: pdfText.includes("x:xmpmeta"),
        },
        hasHello: pdfText.includes("Hello SilverChat"),
        header: [...pdfBytes.subarray(0, 5)],
      };

      let signed = "";
      try {
        await module.sanitizePdfFile(toFile(payload.pdfSigned));
      } catch (error) {
        signed = `${error?.name}:${error?.code}`;
      }
      output.pdfSigned = signed;

      let mp4Subs = "";
      try {
        await module.sanitizeMediaFile(toFile(payload.mp4Subs));
      } catch (error) {
        mp4Subs = `${error?.name}:${error?.code}`;
      }
      output.mp4Subs = mp4Subs;

      let webmSubs = "";
      try {
        await module.sanitizeMediaFile(toFile(payload.webmSubs));
      } catch (error) {
        webmSubs = `${error?.name}:${error?.code}`;
      }
      output.webmSubs = webmSubs;

      const uploadModule = await import("/src/features/messages/lib/upload.ts");
      const preparedMp4 = await uploadModule.prepareUploadFile(
        toFile(payload.mp4),
        new AbortController().signal,
      );
      const preparedMp4Text = new TextDecoder("windows-1252").decode(
        new Uint8Array(await preparedMp4.main.arrayBuffer()),
      );
      output.prepareMp4 = {
        type: preparedMp4.type,
        name: preparedMp4.main.name,
        mime: preparedMp4.main.type,
        width: preparedMp4.width,
        height: preparedMp4.height,
        hasThumb: Boolean(preparedMp4.thumb),
        flags: {
          title: preparedMp4Text.includes("SecretTitle"),
          make: preparedMp4Text.includes("SecretCam"),
          location: preparedMp4Text.includes("+37.7749"),
        },
      };

      const preparedPng = await uploadModule.prepareUploadFile(
        toFile(payload.png),
        new AbortController().signal,
      );
      output.preparePng = {
        type: preparedPng.type,
        mime: preparedPng.main.type,
        width: preparedPng.width,
        height: preparedPng.height,
        size: preparedPng.main.size,
      };

      const preparedPdf = await uploadModule.prepareUploadFile(
        toFile(payload.pdf),
        new AbortController().signal,
      );
      const preparedPdfText = new TextDecoder("windows-1252").decode(
        new Uint8Array(await preparedPdf.main.arrayBuffer()),
      );
      output.preparePdf = {
        type: preparedPdf.type,
        mime: preparedPdf.main.type,
        flags: {
          author: preparedPdfText.includes("SecretAuthor"),
          title: preparedPdfText.includes("SecretTitle"),
        },
      };

      let prepareAbort = "";
      try {
        const aborted = new AbortController();
        aborted.abort();
        await uploadModule.prepareUploadFile(toFile(payload.mp4), aborted.signal);
      } catch (error) {
        prepareAbort = error?.name ?? String(error);
      }
      output.prepareAbort = prepareAbort;

      const controller = new AbortController();
      controller.abort();
      let abortName = "";
      try {
        await module.sanitizeMediaFile(toFile(payload.mp4), { signal: controller.signal });
      } catch (error) {
        abortName = error?.name ?? String(error);
      }
      output.abort = abortName;
      return output;
    }, fixtures);

    assert.equal(results.mp4.kind, "video");
    assert.equal(results.mp4.mime, "video/mp4");
    assert.ok(results.mp4.name.endsWith(".mp4"));
    assert.deepEqual(
      results.mp4.flags,
      {
        title: false,
        artist: false,
        make: false,
        model: false,
        location: false,
        mediabunny: false,
      },
      "MP4 descriptive/GPS tags must be removed",
    );
    assert.equal(results.mp4.meta?.width, 320);
    assert.equal(results.mp4.meta?.height, 240);
    assert.ok(Math.abs((results.mp4.meta?.duration ?? 0) - 1) < 0.2);
    assert.ok(Math.abs((results.mp4.durationSeconds ?? 0) - 1) < 0.2);

    assert.equal(results.m4a.kind, "audio");
    assert.equal(results.m4a.mime, "audio/mp4");
    assert.ok(results.m4a.name.endsWith(".m4a"));
    assert.equal(results.m4a.flags.artist, false);

    assert.equal(results.webm.kind, "video");
    assert.equal(results.webm.mime, "video/webm");
    assert.ok(results.webm.name.endsWith(".webm"));
    assert.equal(results.webm.flags.title, false);
    assert.equal(results.webm.flags.artist, false);
    assert.equal(results.webm.flags.mediabunny, false);
    assert.equal(results.webm.meta?.width, 320);
    assert.equal(results.webm.meta?.height, 240);

    assert.equal(results.mp4Subs, "MetadataUnsupportedError:subtitles");
    assert.equal(results.webmSubs, "MetadataUnsupportedError:subtitles");

    assert.equal(results.pdf.kind, "document");
    assert.equal(results.pdf.mime, "application/pdf");
    assert.ok(results.pdf.name.endsWith(".pdf"));
    assert.deepEqual(
      results.pdf.flags,
      { author: false, title: false, creator: false, producer: false, xmp: false },
      "PDF Info and XMP metadata must be removed",
    );
    assert.equal(Buffer.from(results.pdf.header).toString("latin1"), "%PDF-");
    assert.equal(results.pdfSigned, "MetadataUnsupportedError:signed");

    assert.equal(results.prepareMp4.type, "video");
    assert.equal(results.prepareMp4.mime, "video/mp4");
    assert.ok(results.prepareMp4.name.endsWith(".mp4"));
    assert.equal(results.prepareMp4.hasThumb, true);
    assert.equal(results.prepareMp4.width, 320);
    assert.equal(results.prepareMp4.height, 240);
    assert.deepEqual(results.prepareMp4.flags, {
      title: false,
      make: false,
      location: false,
    });

    assert.equal(results.preparePng.type, "image");
    assert.equal(results.preparePng.mime, "image/webp");
    assert.equal(results.preparePng.width, 2);
    assert.equal(results.preparePng.height, 2);

    assert.equal(results.preparePdf.type, "file");
    assert.equal(results.preparePdf.mime, "application/pdf");
    assert.deepEqual(results.preparePdf.flags, { author: false, title: false });
    assert.equal(results.prepareAbort, "MetadataAbortError");

    assert.equal(results.abort, "MetadataAbortError");
    console.log("metadata-sanitizer-browser: PASS");
  } finally {
    await browser.close();
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
