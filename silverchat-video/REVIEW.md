# Review notes — SilverChat 90 s film

Two masters are delivered from this folder:

- Vertical: `renders/silverchat-90s-vertical.mp4` — 1080 × 1920, 30 fps, 90.000 s, 46.4 MB. Root composition: `index.html` (scenes `compositions/v/e1.html` … `e10.html`).
- Horizontal: `renders/silverchat-90s-horizontal.mp4` — 1920 × 1080, 30 fps, 90.000 s, 38.4 MB. Root composition: `compositions/horizontal.html` (scenes `compositions/h/e1.html` … `e10.html`), rendered with `-c compositions/horizontal.html`.

Both were rendered in one pass each (no re-render was needed after the last audit fixes, except that horizontal was rendered after its check pass).

## What was built

Ten beats on the brief's timings: hook (0–6), brand (6–13), feeling (13–21), chats list through a white flash (21–27), conversation with reaction and voice-note rings (27–39), four 3 s feature cuts on the 5-beat grid at 39 / 42 / 45 / 48 / 51 s (calls, stories, channels, communities), end-to-end encryption zoom on the real pill (51–61), group card with a copy swap (61–71), three-card montage with a "Demo en desarrollo" badge (71–80), logo resolve and fade to black at 89–90 (80–90).

All product imagery is real SilverChat UI captured by `scripts/capture.mjs` from the local app against a mocked backend (`assets/vertical/*.png` 1170 × 2532, `assets/horizontal/*.png` 2880 × 1800). No staging or production data was touched. The logo is recreated in CSS from `public/logo.svg`.

## Creative calls

- **Copy polished freely.** The brief allowed rewording. Final lines: E1 "Habla con los tuyos."; E2 logo, "SilverChat", "Cerca de ti, siempre."; E3 "Conversaciones que se sienten cerca."; E4 "Todos tus chats, en orden."; E5 "Grupos, voz y reacciones."; E6 "Llamadas con los tuyos." / "Novedades que compartir." / "Canales que te mantienen al día." / "Comunidades que suman."; E7 "Cifrado de extremo a extremo." + the app's verbatim pill text; E8 "Tu grupo, a tu manera." then "Reúne a los tuyos."; E9 "Y esto es solo el principio." + "Demo en desarrollo"; E10 logo, "Habla con los tuyos.", "silverchat.online", "© 2026 SilverChat".
- **E6 copy trimmed** so the 3 s cuts read at a glance ("Historias y canales, en un lugar.", "Sigue lo que te interesa.", "Un espacio para cada grupo.").
- **E3 uses abstract HTML/CSS bubbles** instead of any third-party chat visuals; no Meta/WhatsApp/Messenger/Instagram names or marks appear anywhere.
- **E7** zooms toward the real encryption pill (origin `50% -7.9%` vertical, `55.3% 16.7%` horizontal), with scrims and the title/caption placed so the verbatim text stays readable over the zoomed shot. The privacy claim is limited to the pill's own wording.
- **Horizontal is recomposed, not cropped.** E1–E3 and E10 centre copy on the 1920 × 1080 canvas; E4–E8 use a left copy column and the right-hand 1056 × 660 capture card. E4 zooms the chats list capture to 1288 × 805 inside the card so the list itself reads larger.
- **E9 card order** is chats list, channel, stories (z-index 1 / 3 / 2) so the channel screen sits in the central, unobstructed slot.
- **Vertical safe zones**: copy containers are narrowed to x 192–888 to clear TikTok / Reels / Shorts UI checks.
- **Mojibake fix**: two E6 scenes had broken accents after a shell write and were corrected (`Voz y vídeo…`, `Canales que te mantienen al día.`); verified no remaining `Ã` / `Â` / `â€` sequences.
- **Removed** the unmounted `compositions/flash-through-white.html` registry block (it referenced CDN assets) and its stale `hyperframes.json` registry entry; the white-flash mechanic is implemented with brand tokens inside E4.

## Storylines and ideas not built

- No family/character narrative or "abuela" storyline; the film stays product-first with short copy, as the brief's sample prompt allowed.
- No voiceover, captions, or subtitle track (brief: on-screen text + music only).
- No phone bezel/browser chrome; captures float as rounded cards as specified.
- Horizontal scenes were not given bespoke alternate copy or alternate captures; they reuse the same captures at 16:10 with the split layout.
- No additional product claims, security badges, or stats beyond what the app shows.

## Measured vs inspected

Measured:

- `check --json` (vertical, final): `ok=True`, lint 0 errors / 0 warnings / 0 info, runtime 0, motion 0, contrast 0, craft 0, audio 0; layout 0 errors / 0 warnings / 15 info (all at 89.967 s, where the intentional blackout overlay covers E10 — 14 `text_occluded` on E10 text plus 1 `canvas_covered`).
- `check --json` (horizontal, audited in project mode with `index.html` temporarily swapped to the horizontal root): `ok=True`; lint, runtime, motion, contrast, craft, audio all 0 findings; layout 0 errors / 0 warnings / 15 info of the same kind (14 `text_occluded` + 1 `canvas_covered` at 89.967 s).
- `lint --json` on the vertical project: `ok=true`, 0 findings, 14 files scanned, no unmounted compositions.
- `ffprobe` vertical: H.264 yuv420p 1080 × 1920, 30/1 fps, 2700 video frames, AAC 48 kHz stereo, duration 90.000000 s, 46 359 169 bytes, ~4.12 Mb/s.
- `ffprobe` horizontal: H.264 yuv420p 1920 × 1080, 30/1 fps, 2700 video frames, AAC 48 kHz stereo, duration 90.000000 s, 38 398 266 bytes, ~3.41 Mb/s.
- `hyperframes audio --json` on both rendered MP4s: classified `music` (confidence 0.9), 0 warnings, 90 s, 48 kHz, 2 channels, integrated loudness −15.7 LUFS, true peak −1.8 dBFS, trailing silence 89.75–90.0 s (from the 1.5 s fade-out), no voice detected.
- Source music file (`assets/music/silverchat-theme.mp3`): MP3 320 kbps, 48 kHz stereo, 3 601 964 bytes, 90.000000 s, generated deterministically by `scripts/make-music.mjs` (seeded PRNG).
- Late-frame luma (`ffmpeg signalstats` YAVG): at 89.5 s both renders are ~25–26 (blackout partially faded); at 89.95 s both are ~16.0 (full black).
- Frame extraction at 3 s, 55 s and 90 s from the final MP4s confirmed the renders match the snapshots (E1 title, E7 zoomed pill with verbatim caption, E10).

Inspected visually (snapshots / contact sheets):

- Vertical: `snapshot --review` set (26 beats, phone-width sheets, 12 seams) from the vertical check pass — all ten beats and all seams inspected.
- Horizontal: 22 project-mode frames at 3, 9.5, 17, 23.5, 29, 31, 34.1, 40.2, 43.2, 46.2, 49.2, 52.5, 55, 59, 62.5, 66.5, 68.5, 73, 76, 79, 83, 87 and 89.8 s, plus the `snapshot --review` beat sheets and seam sheets for the horizontal pass. Full-resolution frames inspected for 23.5, 40.2, 43.2, 46.2, 49.2, 52.5, 55, 73 and E4 after the zoom polish.
- All 14 source captures were visually reviewed when captured.

## Not checked / limitations

- **The music was not listened to** by a human. It is verified by loudness/peak measurement, classification, onset detection and frame-appropriate structure, not by ear. A human listen before publishing is recommended.
- **No playback review of the MP4s in a player**; only frame extraction at selected timestamps and metadata checks.
- **No real-device / platform overlay test** (TikTok / Reels / Shorts UI simulated only by narrowing copy to x 192–888).
- **Horizontal single-file snapshot is not supported** by the runtime (root timeline and sub-compositions stay inactive outside project mode), so horizontal visual audits were done by temporarily swapping `index.html`; `index.html` was restored to the vertical master afterwards and `lint`/`check` re-run.
- **Motion smoothness** was judged from snapshots and timing design, not from watching full-speed playback.

## Weakest shot

Horizontal E6 (the four 3 s cuts) and E4 remain the weakest shots visually: showing the 16:10 captures whole at 1056 × 660 makes in-app text small in the right card, and `06-comunidad.png` (E6d) has a lot of empty space on its right/bottom inside the card. E4 was improved by zooming the chats-list capture to 1288 × 805; E6 was left at full capture to avoid cutting titles or UI. On a phone-sized viewport the vertical master is the stronger of the two.

## Kept warnings / info

- No warnings remain in either master's check. The only kept findings are the 15 info-level layout notices at 89.967 s in each master, caused by the intended blackout overlay covering E10, and the info-level `container_overflow` opt-out markers (`data-layout-allow-overflow`) on the zoomed E7 shot (vertical and horizontal) and E4 horizontal zoom.

## Tooling notes

- HyperFrames CLI `0.10.59` pinned in `package.json` scripts; telemetry disabled (`~/.hyperframes/config.json` + `HYPERFRAMES_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`); no `feedback` / `events` calls.
- No build step: `npx hyperframes preview` works as-is against `index.html`.
- `renders/` and `.hyperframes/` are local artifacts (gitignored inside `silverchat-video/`); the source project, captures, fonts, vendored GSAP and generated MP3 are committed.
