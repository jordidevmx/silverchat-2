# SilverChat 16-bit celebration film — design spec

## Concept

**SILVERCHAT 16-BIT: MODO COOPERATIVO** — “La partida que se juega en familia.”
A 90-second, 30 fps, Spanish-language pixel-art celebration starring the real SilverChat UI and the blue pixel whale (`ballenita azul`). Family is Player 1, the whale is Player 2. Six worlds recover six hearts and unlock the final co-op family call.

## Deliverables

- `silverchat-video/renders/silverchat-16bit-horizontal-1080p.mp4` — 1920×1080, 30 fps, 90 s.
- `silverchat-video/renders/silverchat-16bit-vertical-1080p.mp4` — 1080×1920, 30 fps, 90 s.
- Fresh, deterministic HyperFrames compositions (`index.html` horizontal root, `compositions/vertical.html` vertical standalone), captured real-UI assets, original pixel art, audio master, tests, and `CREDITS.md`.

## Visual system

- Silver CRT bezel with electric-blue halo framing crisp real SilverChat captures.
- Light-mode pixel sky with real light UI through 0:42, then a same-screen crossfade to neon night and real dark UI.
- Ambient hue rotates smoothly blue → purple → green → yellow → orange → red and closes in warm blue. No sudden white flashes or rapid luminance jumps.
- Pixel typography: Pixelify Sans for display/body and Silkscreen for HUD labels, both OFL and verified for Spanish glyphs.
- Persistent HUD: game banner with world title and a progress bar synced to real 90 s duration, plus points, coins, and hearts that only increase.
- Dynamic titles pair a vivid coloured word with a vertical accent bar.
- Whale chatbox: sender `ballenita azul`, contextual prop per beat, one unique short Spanish line per beat with emoji.

## Beat sheet (shared 90 s grid)

| Time | Beat | World / copy | Real UI content | Whale prop | Whale line |
| --- | --- | --- | --- | --- | --- |
| 0:00–0:05 | Arranque | PRESS START | — | none | ¡Desempolvad el cartucho! Hoy jugamos en cooperativo 🐳🎮 |
| 0:05–0:17 | Nivel 01 | AJUSTES · La sala de mandos | Apariencia anchor (claro/oscuro, 6 acentos, ES/EN, fondos con GIFs), combo: cuenta, 2FA + códigos de respaldo, dispositivos activos, almacenamiento (uso real + Gestión: próximamente), privacidad, notificaciones; E2EE detective beat | detective / lupa | Chsss… lo que se dice aquí se queda aquí 🕵️🔐 |
| 0:17–0:29 | Nivel 02 | CHATS · La central de mensajes | Lista con todos los estados (no leído, fijado, favorito, silenciado, archivado, bloqueado, borrador), combo de 7 filtros, visor de foto de perfil, menú nuevo chat/grupo/canal/mensaje a ti, `Familia` foto exacta, `ex-jefe` cerdo | teclado | Al ex-jefe lo dejamos bloqueadito, que ahí está muy mono 🐷🔒 |
| 0:29–0:43 | Nivel 03 | ADJUNTOS · La mochila | Hero: imagen, vídeo, txt, pdf, docx, xlsx y nota de voz visualmente distintos + registro de llamada/videollamada; MODO NOCHE y crossfade claro→oscuro en la misma pantalla | mochila de inventario | En la mochila cabe de todo… ¡hasta una nota de voz! 🎒📎 |
| 0:43–0:53 | Nivel 04 | NOVEDADES · El teatro de las historias | Visor de historias, añadir/ver, canales seguidos/descubrir/crear/explorar | narradora con capa y libro | Hoy toca cotilleo fino en el teatro de las historias 🎭📖 |
| 0:53–1:03 | Nivel 05 | COMUNIDADES · La plaza | Hero split: lista de chats de comunidad izquierda + chat dentro de comunidad derecha; Avisos solo admin/creador; cotilleo en General; multitud de ballenas | multitud de ballenas | Avisos solo los tocan admins; del cotilleo nos encargamos todos 🐳👀 |
| 1:03–1:20 | Nivel 06 | LLAMADAS · La fiesta | Registro saliente/entrante/contestada/perdida, selector de contacto para nueva llamada, hero videollamada familiar con los 7 (Angii, Ada, Eduardo, Gibran, Yolanda, Corina, Jordi), llamada de voz de comunidad con 4 | teléfono / auriculares | ¡Que se asomen todos! Hoy hay fiesta en pantalla 📞🎉 |
| 1:20–1:30 | LEVEL CLEAR | LEVEL CLEAR · ¿CONTINUAR? | 6/6 mundos, 7/7 en llamada, ¿CONTINUAR? SÍ, “Privacidad primero. Cariño siempre.”, “Hecho en casa, para los nuestros.”; fundido a azul noche | celebración | ¡Nivel completado! ¿Continuamos? La partida sigue cuando queráis 💙 |

## Layouts

- **16:9 Salón arcade:** desktop captures (1440×900 at 2×), title column left, portal/showcase right or centre, whale chatbox bottom-left, HUD top.
- **9:16 Consola de bolsillo:** mobile captures (390×844 at 3×) for most surfaces, compact HUD, portal centre, chatbox bottom. Comunidades and videollamada use a centred desktop TV panel to keep split/grid legible.

## Content rules

- No initial-only avatars: every chat/member/call tile uses a real supplied photo or an illustrated image.
- `Familia` uses exactly the supplied family photo. `ex-jefe` uses a generated funny capitalist-pig illustration (not a real person).
- No false claims: storage shows real used-space UI; management is explicitly labelled “próximamente”.
- No Meta logos or accusations. Light independence message only; the privacy beat is the real in-app E2EE notice with a happy detective/loupe moment.
- Demo chat content is clearly fictional and includes emojis.

## Audio

- Pixabay Music royalty-free chiptune track, documented in `CREDITS.md`; master trimmed to 90 s with smooth fade in/out.
- Original synthesized SFX: coin, rising-pitch combo, level clear, phone, whoosh.
- Cuts and combo hits land on a 120 BPM beat grid (0.5 s beats).

## Render contract

- Every timed visual uses `class="clip"`, `data-start`, `data-duration`; one paused GSAP timeline registered at `window.__timelines.<id>`.
- Deterministic: no wall-clock, unseeded random, fetches, timers, infinite CSS, or `from` tweens; use `fromTo`.
- Local fonts via `@font-face`; local GSAP vendor copy; local media only.
- No telemetry: CLI runs with `DO_NOT_TRACK=1` and `DISABLE_TELEMETRY=1`.

## Verification

- Logic tests for beat-grid coverage, 90 s duration, unique whale lines, section coverage, forbidden copy, asset existence.
- Captures audited for zero initial-only avatars and exact family-photo hash.
- HyperFrames check/lint, snapshots for both ratios, preview status, flash/luminance scan on rendered video, `ffprobe` duration/fps/resolution.
