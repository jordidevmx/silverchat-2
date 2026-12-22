# Credits and licenses

## Fonts

- **Pixelify Sans** (variable, latin + latin-ext subsets) — Google Fonts, SIL Open Font License 1.1. Local files: `assets/fonts/pixelify-sans-latin.woff2`, `assets/fonts/pixelify-sans-latin-ext.woff2`; license: `assets/fonts/OFL-PixelifySans.txt`.
- **Press Start 2P** (latin + latin-ext subsets) — Google Fonts, SIL Open Font License 1.1. Local files: `assets/fonts/press-start-2p-latin.woff2`, `assets/fonts/press-start-2p-latin-ext.woff2`; license: `assets/fonts/OFL-PressStart2P.txt`.
- Both families are bundled locally; the film loads no font CDN at render time. Spanish glyphs (á é í ó ú ü ñ ¿ ¡ …) were verified in the rendered frames.

## Art

- **Ballenita azul (blue whale mascot) and pixel props**: original pixel-art SVGs in `assets/sprites/` (21 whale frames + 22 `icon-*` props), generated deterministically by `scripts/build-sprites.mjs` from inline pixel maps. Palette: body `#4D6BFE`, light belly/eye, dark outline; 11 poses (idle, dash, jump, point, cheer, dance, headphones, detective, trophy, tears, wave). No third-party game characters, sprites or logos are referenced or used.
- **SilverChat logo**: wordmark "Silver" + "Chat" set in Pixelify Sans and recreated in HTML/CSS (no external image), with the HUD mini whale icon and the trophy-whale sprite on the final card. `public/logo.svg` is the reference brand mark; no "DeepSeek" wordmark or text appears anywhere in the film.

## Product captures

- `assets/vertical/*.png` (1170 × 2532) and `assets/horizontal/*.png` (2880 × 1800) are real SilverChat UI screens rendered by `scripts/capture.mjs` from the local app (`pnpm dev` + Playwright) against a mocked Supabase backend. No staging or production data, accounts or third-party services were touched. The fixture names, messages, calls, stories, channels and community are invented for the film.
- Screens (7): conversation (Familia), chats list, calls, story viewer, channel, communities, group info. They are shown inside pixel arcade monitor/cabinet frames in both formats.

## Motion and runtime

- **HyperFrames CLI** `0.10.59` (HeyGen, Apache-2.0), pinned in `package.json` scripts; run locally with telemetry disabled.
- **GSAP** `3.15.0` (GreenSock, standard "no charge" license), vendored locally at `assets/vendor/gsap.min.js` — no CDN at render time.
- **Generated compositions**: `scripts/film-data.mjs`, `film-html.mjs`, `build-shots.mjs`, `build-overlay.mjs`, `build-film.mjs` generate the 48 shots + overlay per format and both roots as dev-only tooling. The generated HTML is committed; there is no runtime build step.

## Music

- HeyGen credits were checked during v1 production with `media-use` (`npx hyperframes auth status` → "Not signed in to HeyGen", `usage --json` unavailable), so no catalog track was used.
- **"SilverChat 16-Bit Celebration"** — original instrumental synthesized locally by `scripts/make-music.mjs` (pure Node synthesis + FFmpeg: band-limited pulse waves, triangle bass, noise drums, arpeggios, retro SFX; no samples, no third-party audio, no voice). 120 BPM, 90.000 s, 48 kHz stereo, 320 kbps MP3, generated deterministically from the script with seeded PRNGs. Owned by this project; free to use in SilverChat communications.
- Rendering: 0.5 s fade-in, 1.5 s fade-out (88.5–90.0 s), loudness normalized to ≈ −16 LUFS / ≤ −3 dBTP (measured: −15.7 LUFS integrated, LRA 2.4 LU, true peak −2.4 dBFS). File: `assets/music/silverchat-16bit-celebration.mp3` (3 601 964 bytes). The v1 `assets/music/silverchat-theme.mp3` was removed.
- Structure: 0–6 s PRESS START fanfare + driving intro, 6–13 s hero theme (C Am F G), 13–21 s bubble-world groove (F G Em Am), 21–27 s power-up riser (Am F G), 27–39 s adventure theme, 39–51 s bonus round with an SFX hit on every sub-cut (39 / 40.5 / 42 / 43.5 / 45 / 46.5 / 48 / 49.5 / 51 s), 51–61 s secret level (stealth then unlock at 56 s), 61–71 s party theme, 71–80 s collect/ascend with coin run, 80–90 s victory resolve (1-UP 80 s, final-card chime 84.1 s, fanfare/confetti 88.0 s).
- SFX palette: jump, coin, power-up, 1-UP, block hit, lock, unlock, fanfare, confetti, heart, voice blips.

## Copy

- All on-screen copy is original Spanish copy for SilverChat. The encryption line in E7 is verbatim from the app's real conversation pill: "Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos." No new privacy or security claims are added.
- Mascot speech bubbles use short Spanish exclamations ("¡Mira esto!", "¡Qué emoción!", "¡Lo logramos!", "¡Vamos por más!", "¡Esto es solo el comienzo!", "¡Gracias por jugar!").
