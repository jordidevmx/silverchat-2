# Credits and licenses

## Fonts

- **Sora** (weights 600–800, latin subset) — Google Fonts, SIL Open Font License 1.1. Local file: `assets/fonts/sora-latin.woff2`.
- **Manrope** (weights 400–800, latin subset) — Google Fonts, SIL Open Font License 1.1. Local file: `assets/fonts/manrope-latin.woff2`.
- Both files are bundled locally; the film loads no font CDN at render time.

## Logo

- `public/logo.svg` from the SilverChat repository, recreated in CSS/HTML inside the composition for animation (blue gradient `#38BDF8 → #1E90FF → #0084FF`, white "S", "Silver" white + "Chat" `#0084FF`).

## Product captures

- `assets/vertical/*.png` (1170 × 2532) and `assets/horizontal/*.png` (2880 × 1800) are real SilverChat UI screens rendered by `scripts/capture.mjs` from the local app (`pnpm dev` + Playwright) against a mocked Supabase backend. No staging or production data, accounts or third-party services were touched. The fixture names, messages, calls, stories, channels and community are invented for the film.
- Screens: conversation (Familia), chats list, calls, story viewer, channel, communities, group info.

## Motion and runtime

- **HyperFrames CLI** `0.10.59` (HeyGen, Apache-2.0), pinned in `package.json` scripts; run locally with telemetry disabled.
- **GSAP** `3.15.0` (GreenSock, standard "no charge" license), vendored locally at `assets/vendor/gsap.min.js` — no CDN at render time.
- **flash-through-white** transition block inspected from the official HyperFrames registry (`npx hyperframes add flash-through-white`); its white-flash mechanic was reimplemented with the film's brand tokens inside the E4 composition (white overlay `opacity 1 → 0` while the capture settles from `scale 1.06` and `blur 10px`). The registry demo content and CDN assets are not used, and the registry file was removed.

## Music

- HeyGen credits were checked with `media-use` (`npx hyperframes auth status` → "Not signed in to HeyGen", `usage --json` unavailable), so no catalog track was used.
- **"SilverChat Theme"** — original instrumental synthesized locally by `scripts/make-music.mjs` (no samples, no third-party audio, no voice). 100 BPM, 90.000 s, 48 kHz stereo, generated deterministically from the script (seeded PRNG). Owned by this project; free to use in SilverChat communications.
- Structure: 0–13 s piano + pads, 13–27 s soft pulse, 27–61 s build with beat (accent hits on the E6 cuts at 39/42/45/48/51 s), 61–71 s warm drop, 71–90 s final swell and resolve; 0.5 s fade-in and 1.5 s fade-out.

## Copy

- All on-screen copy is original Spanish copy for SilverChat. The encryption line in E7 is verbatim from the app's real conversation pill: "Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos."
