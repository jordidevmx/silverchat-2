# Review notes — SilverChat "16-Bit Celebration" 90 s film (v2)

Two masters are delivered from this folder:

- Vertical: `renders/silverchat-90s-vertical.mp4` — 1080 × 1920, 30 fps, 90.000 s, 38 093 649 bytes (~3.39 Mb/s). Root composition: `index.html` (48 shots `compositions/v/s01.html` … `s48.html` + `compositions/v/overlay.html`).
- Horizontal: `renders/silverchat-90s-horizontal.mp4` — 1920 × 1080, 30 fps, 90.000 s, 36 413 004 bytes (~3.24 Mb/s). Root composition: `compositions/horizontal.html` (48 shots `compositions/h/s01.html` … `s48.html` + `compositions/h/overlay.html`), rendered with `-c compositions/horizontal.html`.

Both were rendered with `-q delivery` in one pass each, after the final vertical and horizontal check passes. No re-render was needed after the last audit fixes.

## What was built

A 90 s Spanish 16-bit game-style celebration starring the blue pixel whale ("la ballenita azul"), on a 120 BPM grid with 10 levels and 48 shots per format:

- **Levels:** 01 PRESS START (0–6), 02 SILVERCHAT (6–13), 03 CONVERSACIÓN (13–21), 04 TUS CHATS (21–27), 05 GRUPOS Y VOZ (27–39), 06 MINI-JUEGOS (39–51), 07 NIVEL SECRETO (51–61), 08 TU GRUPO (61–71), 09 COLECCIÓN (71–80), 10 CELEBRACIÓN (80–90).
- **Shot plan:** 4 × 1.5 s, 4 × 1.75 s, 4 × 2 s, 4 × 1.5 s, 6 × 2 s, 8 × 1.5 s (two sub-cuts per E6 feature), 5 × 2 s, 4 × 2.5 s, 4 × 2.25 s, 5 × 2 s. The image cuts faster while the copy persists in the overlay for 2–4 s.
- **Mascot:** original pixel-art blue whale in 11 poses (idle, dash, jump, point, cheer, dance, headphones, detective, trophy, tears, wave) with two-frame animation, left/right slot moves and cut-dashes, and Spanish speech bubbles signed "BALLENITA AZUL". No "DeepSeek" wordmark or text appears; SilverChat is the only named brand.
- **Look:** dark `#0A0E14` base with per-level arcade palettes, hard pixel borders, offset shadows with no blur, dithering, scans, seeded stars/confetti/fireworks, local OFL pixel fonts (Pixelify Sans + Press Start 2P). The 7 real SilverChat captures are reused inside pixel arcade monitor/cabinet frames (`SILVERCHAT` marquee, bezel, screen, `1UP` deck) with camera pans/zooms; key UI stays visible.
- **Persistent HUD overlay:** mini whale logo, `NIVEL 01/10`…`NIVEL 10/10` + level name, increasing `PUNTOS` score (to 124800) and coin counter (to ×48), 3 hearts, progress bar with a travelling whale marker.
- **E10:** "¡Sí, lo hemos conseguido!" + `GAME CLEAR` stamp, pixel fireworks/confetti/trophy, then the final card: trophy whale + "SilverChat" wordmark, "Habla con los tuyos.", `PRESS START` + `silverchat.online`, "© 2026 SilverChat", "Hecho con 💙 por tu ballenita azul"; at 87.95 s the main block swaps to "Continuará…", then fade to black at 89.05–89.90 s.
- **Audio:** original "SilverChat 16-Bit Celebration" — 120 BPM chiptune (pulse lead, triangle bass, noise drums, arpeggios) + retro SFX (fanfare, jump, coin, power-up, 1-UP, block hit, lock, unlock, heart, voice blips, confetti, chime), synthesized deterministically by `scripts/make-music.mjs`; old v1 `silverchat-theme.mp3` removed.
- **Generator:** data-driven dev-only scripts in `scripts/` emit both formats; generated HTML, sprites and MP3 are committed, so `npx hyperframes preview` works with no build step.

## Creative calls

- **120 BPM + faster cuts.** Every shot lands on a beat/half-beat; E6 splits each feature into two 1.5 s images with SFX hits at 39 / 40.5 / 42 / 43.5 / 45 / 46.5 / 48 / 49.5 / 51 s. Titles and subs stay in the overlay across sub-cuts so the copy is not cut mid-read.
- **Whale on every shot.** The whale is in the floor foreground of every shot and celebration card, switching sides with a short "cut-dash" at cuts that would otherwise teleport it; it flips with `scaleX` and idles with a two-frame bob.
- **E6 features** are llamadas, historias, canales and comunidades, each with a `MINI-JUEGO n/4` stamp and its real capture; the E6 copy is trimmed for fast reads.
- **E7 privacy beat** keeps the app's verbatim line: "Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos." It is shown in a lock-framed copy card next to the zoomed conversation capture (51.15–55.60 s), then resolves with the unlock beat and "¡Nivel secreto superado!". No new privacy/security claims were added.
- **Bubbles** are short Spanish exclamations ("¡Mira esto!", "¡Qué emoción!", "¡Lo logramos!", "¡Vamos por más!", "¡Esto es solo el comienzo!", "¡Gracias por jugar!") and dock to the whale's side so they do not cover the `1UP` deck label or key capture UI.
- **Horizontal is recomposed, not cropped.** HUD spans the top (left 154, top 26), copy sits in a left column (left 154, top 168, width 552), the arcade cabinet sits at right (x 760, y 150, 1000 × 820), the floor starts at y 970, the whale uses left/right slots at [150, 838] / [1480, 838], and the final card is centred at left 520 top 150 width 880. Vertical uses its own cabinet/camera geometry (cabinet x 150 y 560, 780 × 1020) and copy zone left 192 width 696.
- **Bans respected:** no Meta/WhatsApp/Messenger/Instagram names or logos, no third-party game IP, no `DeepSeek` text, no third-party sprites; all icons are original pixel SVGs.
- **Fonts and sprites are local:** Pixelify Sans (variable) and Press Start 2P (latin + latin-ext) with OFL files; 43 generated SVGs in `assets/sprites/` (21 whale frames + 22 icons).

## Measured

- `check --json` (vertical, final, `.hf-check.json`): `ok=true`, `strict=false`. lint 0 / 0 / 0, runtime 0 / 0 / 0, motion 0 / 0 / 0, contrast 0 / 0 / 0, audio 0 / 0 / 0 (errors / warnings / info). layout: 0 errors, 31 warnings (1 `rotation_pivot_drift` heuristic + 30 `outside_safe_zone`), 13 info. craft: 0 errors, 1 warning (`text_below_floor`, 24 HUD/stamp micro-text elements under the 28 px floor).
- `check --json` (horizontal, final, audited in project mode with `index.html` temporarily swapped to `compositions/horizontal.html`, `.hf-check-h.json`): `ok=true`, `strict=false`. lint, runtime, motion, contrast, audio: 0 findings each. layout: 0 errors, 1 warning (`rotation_pivot_drift`), 13 info. craft: 0 errors, 1 warning (`text_below_floor`: 61 micro-text elements, smallest `DEMO EN DESARROLLO` stamp at 12 px). `index.html` and `.hyperframesignore` were restored to the vertical master immediately after the audit.
- `ffprobe` vertical: H.264 yuv420p 1080 × 1920, 30/1 fps, 2700 video frames, AAC 48 kHz stereo (~204.6 kb/s), duration 90.000000 s, 38 093 649 bytes, format bitrate ~3.39 Mb/s.
- `ffprobe` horizontal: H.264 yuv420p 1920 × 1080, 30/1 fps, 2700 video frames, AAC 48 kHz stereo (~204.6 kb/s), duration 90.000000 s, 36 413 004 bytes, format bitrate ~3.24 Mb/s.
- `ffmpeg ebur128` on both rendered MP4s: integrated loudness −15.8 LUFS, LRA 2.4 LU, true peak −2.0 dBFS (stereo, 48 kHz).
- Source music `assets/music/silverchat-16bit-celebration.mp3`: MP3 320 kb/s, 48 kHz stereo, 90.000000 s, 3 601 964 bytes; ebur128 −15.7 LUFS, LRA 2.4 LU, true peak −2.4 dBFS; generated deterministically by `scripts/make-music.mjs` (seeded PRNG, 0.5 s fade-in, 1.5 s fade-out).
- Late-frame luma (`ffmpeg signalstats` YAVG): at 89.5 s vertical ≈ 37.9 / 36.3 and horizontal ≈ 37.7 (blackout fading in); at 89.95 s both = 16.0 (full black).
- Final-MP4 frame extraction at 1.3, 31.8, 45.5, 53.5, 72.2, 86.5, 88.4 and 89.95 s for both masters confirmed the rendered frames match the audited snapshots (E1 title + HUD + whale bubble, E5 conversation, E6 channel, E7 privacy card, E9 collection, E10 final card/Continuará, full black).
- Banned-term scan across both roots and all generated compositions found only unrelated matches (`<meta charset="UTF-8" />` / viewport tag); no Meta/WhatsApp/Messenger/Instagram/DeepSeek or third-party game IP text appears.

## Inspected visually (snapshots / contact sheets)

- Vertical: contact sheets and full-resolution frames across all ten levels and transitions, including 1.3, 10.6, 31.8, 45.5, 53.5, 54, 56.5, 62, 64.5, 68.5, 70.5, 72.2, 76, 81, 86.5, 88.4, 89.6 s; fixed E5/E7 capture framing, HUD progress-bar margin, bubble/1UP overlap, and E10 "Continuará…" layout after review.
- Horizontal: 20 project-mode frames at 1.3, 6.8, 12.2, 15.6, 25.0, 31.8, 36.0, 39.8, 43.0, 48.8, 53.5, 56.8, 62.4, 67.0, 72.2, 78.8, 81.0, 85.5, 88.4, 89.6 s, plus full-resolution checks of E4, E6, E7, E9, E10, and the final rendered MP4 frames above.
- All 7 source captures (both orientation sets) were reviewed when captured in v1 and are unchanged.

## Not checked / limitations

- **The music and SFX were not listened to by a human.** Sync and structure are verified by scripted cue times, loudness/peak measurement and frame inspection, not by ear. A human listen before publishing is recommended.
- **No full-speed playback review in a video player**; verification used frame snapshots, final MP4 frame extraction and metadata/loudness measurements.
- **No real-device platform UI test** (TikTok / Reels / Shorts overlays are approximated by the layout safe-zone heuristic; see kept warnings).
- **Horizontal single-file snapshot is not supported** by the runtime, so horizontal visual QA and check used a temporary `index.html` swap in project mode; the vertical root was restored and re-checked afterwards.
- **Motion smoothness** was judged from frame snapshots and timing design (stepped pixel-game eases), not by watching continuous playback.

## Weakest shot

Horizontal E7 (NIVEL SECRETO) shows the encryption pill small inside the full conversation capture on the right-hand cabinet, so the large lock-framed copy card on the left carries the verbatim privacy line; vertical frames the conversation capture tighter and reads stronger. Horizontal E9/E10 fill the frame better because the celebration stage uses the full canvas.

## Kept warnings / info

- **`outside_safe_zone` (vertical, 30 warnings):** the HUD sits at top 44 (TikTok/Reels/Shorts top edge), and some copy blocks, speech bubbles and stamps touch the lower platform UI band. This is intentional full-bleed arcade framing; all reading copy stays inside the 1080 px frame and was visually checked at phone width.
- **`rotation_pivot_drift` (1 warning per format):** heuristic false positive — the whale container translates between left/right slots while tilting briefly during moves; the sprite flips around its own centre and the idle bob is vertical, verified in frames.
- **`text_below_floor` (1 warning per format):** arcade HUD micro-labels (score/coins 13–14 px, level number 15 px, stamps 12–15 px) and legal line are intentional game-UI texture; main titles (64–96 px+), subs and speech-bubble text are at or above readable sizes. `data-layout-ignore` was applied to the `BALLENITA AZUL` bubble label, `1UP` deck label, `SILVERCHAT` marquee text, copyright line and confetti so the checks focus on reading copy.
- **Layout info findings** at the final blackout frames are expected (black overlay covers the final-card content).

## Tooling notes

- HyperFrames CLI `0.10.59` pinned in `package.json` scripts; telemetry disabled (`~/.hyperframes/config.json` + `HYPERFRAMES_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`); no `feedback` / `events` calls.
- Generator scripts: `node scripts/build-film.mjs` (both masters, 48 shots + overlay each), `node scripts/build-sprites.mjs` (43 SVGs), `node scripts/make-music.mjs` (MP3). Outputs are committed; no runtime build.
- `.hyperframesignore` hides `compositions/horizontal.html` and `compositions/h/` from the default vertical project scan; horizontal render uses `-c compositions/horizontal.html`.
- `renders/`, `.hyperframes/`, `.hf-*.json` are local artifacts (gitignored inside `silverchat-video/`); the source project, captures, fonts, sprites, vendored GSAP and generated MP3 are committed.
