# SilverChat 16-bit Celebration — implementation plan

Supersedes the v1 "warm/elegant" cut on branch `feat/silverchat-video`. Same 90 s, same two masters, same 10
sections with the original boundaries (E1 0–6, E2 6–13, E3 13–21, E4 21–27, E5 27–39, E6 39–51 with features at
39/42/45/48/51, E7 51–61, E8 61–71, E9 71–80, E10 80–90), re-cut into 48 short shots on a 120 BPM grid.

## Approved direction

- Energetic 16-bit arcade film; the DeepSeek blue whale ("la ballenita azul", original pixel-art sprite, no
  "DeepSeek" wordmark) is the mascot in every shot, moving across the screen and presenting each section.
- Celebration tone: pride and joy for how far the project has come ("¡Sí, lo hemos conseguido!") and excitement
  for what is next ("y esto es solo el comienzo", "Continuará…").
- Audio: new original chiptune "SilverChat 16-Bit Celebration" at 120 BPM + retro SFX, synthesised in Node +
  FFmpeg by `scripts/make-music.mjs`, 48 kHz stereo, 90.000 s, ≈ −15/−16 LUFS, TP ≤ −2 dBFS.
- Vertical 1080×1920 and horizontal 1920×1080, horizontal recomposed (not cropped). Local OFL pixel fonts:
  Pixelify Sans (variable) + Press Start 2P, latin + latin-ext woff2 in `assets/fonts/`.
- Captures: the 7 real vertical and 7 real horizontal captures in `assets/`, inside pixel arcade monitors with
  hard borders, no key UI covered. No third-party brands/game IP; E7 uses only the verbatim pill sentence.

## Architecture

- `scripts/build-sprites.mjs` → `assets/sprites/*.svg`: original pixel-art whale poses (idle, dash, jump,
  point, cheer, dance, headphones, detective, trophy, tears, wave) + pixel icons.
- `scripts/film-data.mjs`: 48-shot list, copy phases, whale bubbles, HUD levels, shot variants and cues.
- `scripts/build-film.mjs`: committed dev-only generator producing `index.html`, `compositions/horizontal.html`,
  `compositions/v/sNN.html` + `overlay.html`, `compositions/h/sNN.html` + `overlay.html`. No runtime build needed.
- Root: 48 shot clips on lane 1, one 90 s overlay clip on top (HUD + copy + whale + bubbles + final fade), audio
  `<audio id="bgm">`. Root timeline is a paused 90 s dummy; each shot and overlay registers its own paused GSAP
  timeline keyed by its composition id. Fallback if overlapping clips misbehave: merge overlay content per shot.
- HUD: mini pixel logo, `NIVEL 01/10` + level name, 3 hearts, score/coin odometers increasing, progress bar with
  whale marker. Vertical HUD inside x 192–888 at the top; horizontal HUD in the top strip with 8% margins.
- Copy panel: RPG-style dark panel + hard pixel border/offset shadow; titles/subs/bubbles persist 2–4 s (cut the
  image, not the text) while shots and whale change.
- Shots: column-wipe cut transitions, themed pixel worlds, arcade monitor captures with zooms, stamps
  ("MINI-JUEGO n/4", "NIVEL COMPLETADO", "DEMO EN DESARROLLO", "GAME CLEAR"), pixel confetti/fireworks, screen shake.

## Copy phases (vertical; horizontal same text recomposed)

| ID | Time | Title | Sub |
|---|---|---|---|
| E1A | 0.15–2.95 | Habla con los tuyos. | Mensajes, llamadas y novedades en una sola app. |
| E1B | 3.15–5.90 | Todo en una sola app. | Mensajes, llamadas y novedades. |
| E2A | 6.15–9.35 | SilverChat | Cerca de ti, siempre. |
| E2B | 9.65–12.85 | La app para hablar con los tuyos. | Simple, cercana y siempre a mano. |
| E3A | 13.15–16.75 | Conversaciones que se sienten cerca. | Grupos, notas de voz y reacciones. |
| E3B | 17.00–20.85 | Cada mensaje cuenta. | Grupos, notas de voz y reacciones. |
| E4A | 21.15–24.35 | Todos tus chats, en orden. | Lo importante, a un vistazo. |
| E4B | 24.65–26.85 | ¡Nivel superado! | Tus chats, listos para la acción. |
| E5A | 27.15–30.55 | Grupos, voz y reacciones. | Lo que importa, dicho a tu manera. |
| E5B | 30.85–33.85 | Reacciona en un toque. | Un corazón lo dice todo. |
| E5C | 34.05–36.85 | Tu voz, más cerca que nunca. | Notas de voz con toda la emoción. |
| E5D | 37.05–38.85 | Un grupo, mil momentos. | Mensajes, voz y reacciones en acción. |
| E6A | 39.10–41.90 | Llamadas con los tuyos. | Voz y vídeo, cuando lo necesitas. |
| E6B | 42.10–44.90 | Novedades que compartir. | Historias y canales, en un lugar. |
| E6C | 45.10–47.90 | Canales que te mantienen al día. | Sigue lo que te interesa. |
| E6D | 48.10–50.85 | Comunidades que suman. | Un espacio para cada grupo. |
| E7A | 51.15–55.60 | Cifrado de extremo a extremo. | Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos. |
| E7B | 55.90–60.80 | ¡Nivel secreto superado! | Candado desbloqueado. Sigamos jugando. |
| E8A | 61.15–65.60 | Tu grupo, a tu manera. | Nombre, foto y descripción. |
| E8B | 65.90–70.75 | Reúne a los tuyos. | Un espacio solo para vosotros. |
| E9A | 71.15–74.60 | Y esto es solo el principio. | Tres tarjetas para tu colección. |
| E9B | 74.95–79.70 | ¡Sí, lo hemos conseguido! | Demo en desarrollo · ¡Vamos por más! |
| E10A | 80.10–83.70 | ¡Sí, lo hemos conseguido! | ¡Misión completada! Nivel 10/10 |
| E10B | 84.05–87.75 | Habla con los tuyos. | PRESS START · silverchat.online (+ signature) |
| E10C | 87.95–89.30 | Continuará… | Hecho con ♥ por tu ballenita azul · © 2026 SilverChat |

Final black fade: 88.95–90.0 in overlay (`#000`). E7 sub is the verbatim sentence from the real pill only.

## QA / definition of done

1. `node scripts/build-sprites.mjs && node scripts/build-film.mjs` deterministic; local font glyph check.
2. Vertical: `hyperframes lint --json` 0 findings; `check --json --snapshots` clean (only intentional blackout
   informatives at 89.97 s); inspect snapshots at every cut and copy phase; fix overflow/contrast/occlusion.
3. Horizontal: same checks in project mode via temporary index swap (restore vertical afterwards).
4. Music: rewrite `scripts/make-music.mjs`; verify `ffprobe` (90.000 s, 48 kHz stereo), `ebur128` loudness/TP,
   `hyperframes audio --json`.
5. Render both masters `-quality delivery`; verify ffprobe, audio classification, black luma at 89.95 s, extract
   frames from final MP4s and inspect.
6. Update `SPEC.md`, `CREDITS.md`, `REVIEW.md`; clean temp artifacts; commit (no push/PR without approval).
