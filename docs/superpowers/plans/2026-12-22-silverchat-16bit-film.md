# SilverChat 16-bit celebration film — implementation plan

## Task 1 — Foundation and cleanup

- Record design spec, plan, and progress ledger.
- Extract the seven family/contact images from the session database; copy the ten supplied gallery images from `Pictures`; generate the capitalist-pig illustration and Corina's pixel avatar.
- Delete every old video artifact in `silverchat-video/` except project config (`package.json`, `hyperframes.json`, `hyperframes.lock.json`, `meta.json`, `AGENTS.md`, `.gitignore`, `.hyperframesignore`).
- Fetch OFL pixel fonts and a Pixabay Music chiptune track; record source and license.

## Task 2 — Real UI capture pipeline

- Write a fresh Playwright capture script with a mocked Supabase backend, Spanish locale, fixed clock, real family/contact data, all section A–F surfaces, light and dark themes, desktop 1440×900@2 and mobile 390×844@3.
- Run against an isolated Vite dev server with disposable env values.
- Audit captures: no initial-only avatars, exact family photo, all required states present.

## Task 3 — Original pixel art and audio

- Generate fresh pixel sprites (whale poses/props, hearts, coins, stars, clouds, CRT frame) and background layers.
- Build original SFX (coin, rising combo, level clear, phone, whoosh) and master the Pixabay track to 90 s with fades.

## Task 4 — Deterministic compositions

- Build shared CSS/JS design system for 16:9 and 9:16, HUD, dynamic titles, whale chatbox, CRT/scanline overlay, ambient hue rotation, light→dark crossfade.
- Build both 90 s compositions on the approved beat sheet, with real UI captures central and all section A–F states covered.
- Register paused GSAP timelines for horizontal and vertical compositions.

## Task 5 — Tests and verification

- Write and run logic tests for beat coverage, duration, unique whale lines, sections, assets, and copy rules.
- Run HyperFrames check/lint, snapshots, preview status, rendered-video luminance/flash scan, `ffprobe`, and content audit.
- Render both MP4s, update `CREDITS.md`, commit task files only, and report.
