# SilverChat 90-second video — Implementation Plan

Date: 2026-12-21
Branch: `feat/silverchat-video` (worktree `.worktrees/feat-silverchat-video`)

## 1. Verified current state

- HyperFrames is not installed globally. The official package is `hyperframes@0.10.59` (HeyGen, Apache-2.0). Node v26.13.1 and FFmpeg 9.0.2 meet the requirements (Node >= 22.19).
- The official skills were read from the HyperFrames repository (`/hyperframes`, `/hyperframes-cli`, `/hyperframes-registry`, `/media-use`) plus their format, launch, vertical, motion, sound, spec and review references.
- No `assets/` or `silverchat-video/` existed in the checkout. Product screenshots do not exist in the repo (only splash/logo images), so they are generated from the real app with a mocked backend.
- Git: work happens in a dedicated worktree on branch `feat/silverchat-video`.

## 2. Implementation decisions

- **Worktree:** isolated branch `feat/silverchat-video`; primary checkout stays clean on `main`.
- **Install:** pin `hyperframes@0.10.59` locally in the video project (no global install). Skills are not installed into the repo (`init --skip-skills`); they are read from the official source.
- **Telemetry:** disabled by owner request in `~/.hyperframes/config.json`; CLI calls also set `HYPERFRAMES_NO_TELEMETRY=1` and `DO_NOT_TRACK=1`.
- **Project:** a single `silverchat-video/` with two entries:
  - `index.html`: vertical master, 1080×1920, 30 fps.
  - `compositions/horizontal.html`: standalone horizontal, 1920×1080, 30 fps.
  - Scenes split by orientation, sharing `assets/fonts`, `assets/music` and identical timings/copy.
- **Fonts:** local WOFF2 files for Sora (600/700/800) and Manrope (400–800) in `assets/fonts/` with `@font-face`; no CDN.
- **Tokens:** background `#0A0E14`, silver `#C9D1D9`, accent blue sampled from the real `public/logo.svg` gradient (`#38BDF8 → #1E90FF → #0084FF`). Sora for titles, Manrope for subtitles. Fades, subtle tracking-in, slow push-in (scale ≤ 1.06), power2/power3 easing, nothing bouncy, 8% safe margins, text never covers key UI.
- **Motion:** paused GSAP timelines registered in `window.__timelines.<id>`, `fromTo` only, seeded PRNG for particles/bubbles, no `setTimeout`, stray rAF, `repeat: -1`, or `Math.random`.
- **Screenshots:** real app UI captured with Playwright against the existing mocked-backend browser-test pattern (no Staging/Production data). Mobile captures ~1170×2532, desktop ~2880×1800, stored in `assets/vertical/` and `assets/horizontal/` (7 screens × 2 orientations). HTML/CSS fallback using real tokens only if a screen is not clean.
- **Music:** check HeyGen credits with `media-use`; if unavailable, synthesize an original instrumental 100 BPM track, exactly 90.000 s (E6 cuts every 3 s = 5 beats), with the requested arc and 0.5 s fade-in / 1.5 s fade-out. Source and license documented in `CREDITS.md`.
- **Missing assets:** no placeholder captures ship in the final render; a pre-render gate aborts if any capture is missing or still a placeholder.

## 3. Execution order

1. Scaffold and install: worktree → `npx hyperframes init silverchat-video --skip-skills --non-interactive --resolution portrait` → pin `hyperframes@0.10.59` → `doctor --json`, `memory --json`, `usage --json`.
2. Tokens and fonts: `SPEC.md` with concrete numbers (8% margins, sizes, durations, eases), local WOFF2 files, color and typography variables.
3. Asset validation: check names, dimensions and legibility of the 14 PNGs; sample the logo blue; report any missing or dirty capture.
4. Vertical scenes: assemble E1–E10 with `data-start` / `data-duration` / `data-track-index`, plus `flash-through-white` installed from the registry for E4.
5. Vertical quality: `lint`, `check --json`, `snapshot --review`, frame review; fix errors and warnings.
6. Preview: `npx hyperframes preview --background`, verify HTTP 200 and review the URL.
7. Horizontal adaptation: recompose every scene for 1920×1080 with text in free zones, not a re-crop of the vertical layout.
8. Horizontal quality: same lint/check/review (temporarily mirror the horizontal entry as `index.html` if `check` only audits `index.html`).
9. Render and delivery: local render of both MP4s, `ffprobe` to confirm dimensions, 30 fps and 90.0 s, `npx hyperframes audio` to measure presence and level, report paths, duration, music source and incidents. Commit on the branch; no push or PR without approval.

## 4. Planned scene structure

| Scene | Time | Content |
|---|---|---|
| E1 | 0–6 s | Black, faint particles, fade-in and tracking; hook text |
| E2 | 6–13 s | CSS logo with blue glow, assembly 0.85→1 + wordmark |
| E3 | 13–21 s | Grey HTML/CSS chat bubbles drifting; feature text |
| E4 | 21–27 s | `flash-through-white` + chats list capture with push-in |
| E5 | 27–39 s | Conversation capture push-in 1.0→1.06; ❤️ reaction around 31 s and glow on voice note |
| E6 | 39–51 s | Cuts every 3 s to the beat: call, stories, channel, community |
| E7 | 51–61 s | Zoom into the encryption pill of the conversation capture; title and subtitle |
| E8 | 61–71 s | Family/group card capture; text 1 (61–65 s) and larger text 2 (65–71 s) |
| E9 | 71–80 s | Montage of three captures; “demo en desarrollo” badge |
| E10 | 80–90 s | Logo + wordmark with glow; URL, signature and fade to black 89–90 s |

## 5. Known constraints

- The 14 screenshots do not exist in the repo; they are generated from the real app using mocked data so no real accounts are touched.
- HeyGen is not signed in, so the music track is synthesized locally and documented in `CREDITS.md`.
