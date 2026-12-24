# Review — SilverChat 16-bit: Modo Cooperativo

Date: 2026-12-24 · Branch `feat/silverchat-video` · Worktree `feat-silverchat-video`

## Deliverables

| Output | Spec | Verified |
| --- | --- | --- |
| `renders/silverchat-16bit-horizontal-1080p.mp4` | 1920×1080, 30 fps, 90 s, MP4 + audio | `ffprobe`: H.264 `yuv420p`, 1920×1080, 30/1 fps, 2700 frames, 90.000 s, AAC stereo 48 kHz (~197 kbps), 39.7 MB (41.65 MB) |
| `renders/silverchat-16bit-vertical-1080p.mp4` | 1080×1920, 30 fps, 90 s, MP4 + audio | `ffprobe`: H.264 `yuv420p`, 1080×1920, 30/1 fps, 2700 frames, 90.000 s, AAC stereo 48 kHz (~197 kbps), 33.0 MB (34.57 MB) |

Renders live in `renders/` (gitignored, as configured). Rendered with `npx hyperframes@0.10.59 render -q delivery -w 4` (horizontal: project root; vertical: `-c compositions/vertical.html`).

## Automated gates

### Horizontal (`index.html`)

`npx hyperframes@0.10.59 check --json` → `ok: true`, exit 0.

- **Lint:** 0 errors, 10 warnings — authoring advisories for a single-file root with 8 scene clips (`composition_file_too_large`, `timeline_track_too_dense`, 8× `nested_structure_needs_subcomposition`) and `composition_unmounted` for the standalone 9:16 master. The single-file layout is intentional so the persistent HUD, ambient hue rotation, day→night sky and whale chatbox stay continuous across all cuts with one paused root timeline.
- **Runtime:** 0 errors/warnings.
- **Layout:** 0 errors/warnings at the 9-grid + transition sweep.
- **Contrast:** 0 errors/warnings (WCAG AA pass).
- **Audio:** 0 errors/warnings; soundtrack probed readable.
- **Craft:** 1 warning — `text_below_floor` (HUD labels, combo badges, rail captions and chips intentionally use arcade microtype below the 28 px phone-reading floor; all key copy, titles, whale lines and closing copy are larger).

### Vertical (`compositions/vertical.html`)

Validated in a temporary project mount (`.hyperframes/vertical-project/` = vertical HTML as `index.html` + `assets` junction; removed after check) because the CLI check only runs the project entry: `npx hyperframes@0.10.59 check .hyperframes/vertical-project --json` → `ok: true`, exit 0.

- **Lint:** 0 errors, 10 warnings (same single-file advisories).
- **Runtime:** 0 errors/warnings.
- **Layout:** 0 errors, 80 warnings — all `outside_safe_zone` (TikTok / Reels / Shorts UI safe-area advisories for a full-frame 9:16 design; HUD sits at the top and whale chatbox at the bottom by design).
- **Contrast:** 0 errors/warnings.
- **Audio:** 0 errors/warnings.
- **Craft:** 1 warning — same `text_below_floor` microtype note.

### Logic tests

`node --test tests/film-logic.test.mjs` → **12/12 passing**:

- root contract, 90 s duration, 1920×1080 / 1080×1920, local GSAP/CSS/fonts/audio, sound MP3 90.000 s stereo;
- 8 contiguous scene clips exactly covering 0–5–17–29–43–53–63–80–90 s;
- 8 exact unique whale lines in the right windows, sender `ballenita azul`, all contextual props present;
- HUD world labels, progress bar synced to 90 s, strictly increasing points/coins/hearts, final values (`015200`, `×42`, `6/6`, `7/7`);
- all §9 content sections A–F and ending copy present with real captures, light→dark theme split, mobile captures in vertical except the TV-panel desktop shots (Comunidades + family video call);
- no forbidden copy (no Meta/WhatsApp/Telegram/etc., no accusations, no placeholders) and light independence message present;
- determinism/contract scan (no timers, random, fetch, infinite loops, `from()` or `repeat`, local fonts only, no CSS transforms on GSAP-transformed elements);
- every referenced local asset exists and is a valid non-empty PNG/font/audio file;
- no initials-only avatars: every seed profile/chat/avatar maps to a real supplied photo or original illustration; no failed/stale captures;
- `Familia` provenance: `assets/source/familia.jpg` SHA-256 matches the extracted original byte-for-byte (`c4289cba…07a3`), `Familia` chat avatar and media both point to it;
- storage beat: real used-space capture + “Almacenamiento: uso real” + “Gestión: próximamente” caption.

### Render verification

- **Frames inspected from the actual MP4s** at 78 s and 86.5 s (horizontal) and 78 s (vertical): family video call shows all 7 tiles (Tú/Jordi, Angii, Ada, Eduardo, Gibran, Yolanda, Corina) + 7/7 badge; ending shows `LEVEL CLEAR`, `¿CONTINUAR? SÍ`, 6/6, 7/7, closing copy and celebration whale.
- **Snapshots reviewed** at 0, 2.5, 6, 15.5, 25.5, 30.5, 34.5, 37.5, 39.5, 42.6, 46–51, 58, 68.5, 71.5, 74, 78, 84.5, 86.5, 89, 89.9 s across both ratios: titles, chips, privacy detective overlay, MODO NOCHE crossfade, communities split, Peña 4-person voice call, family video call, ending and final night-blue fade.
- **Flash / luminance scan** (30 fps RGB 64×36 sampling of both MP4s):
  - Horizontal: mean luma range 26.0–129.1 / 255, max pure-white pixel share 2.8 %, max frame-to-frame mean-luma delta 18.6/255 (at a UI reveal, not a white flash).
  - Vertical: mean luma range 25.6–131.8 / 255, max pure-white pixel share 4.7 %, max frame-to-frame mean-luma delta 13.5/255 (at the 80 s cut to the dark ending).
  - No white frames, no flashes, no sudden luminance spikes; transitions land on the 120 BPM grid and the sky/day→night + ending fades are smooth.
- **Audio levels:** both renders mean −14.3 dB, max −1.5 dB (no clipping).
- **Studio preview:** `npx hyperframes preview --background` running; `--status` confirmed PID and Studio URL (see final handoff).

## Content audit

- **A – Ajustes:** appearance (claro/oscuro/sistema, 6 accents, ES/EN), chat backgrounds incl. GIFs, account, security/2FA, backup codes, active devices, storage (real used space + “Gestión: próximamente”), privacy + real in-app E2EE notice crop + detective whale/loupe, notifications.
- **B – Chats:** list with unread/pinned/favorite/muted/archived/blocked/draft states; 7 filters (`Todos` + Favoritos, No leídos, Grupos, Archivados, Silenciados, Bloqueados); profile photo viewer for `Familia` (exact family photo) and `ex-jefe` (capitalist-pig illustration); new chat/group/channel/message-yourself menu; family members list with real or illustrated photos.
- **C – Adjuntos:** distinct image, video, TXT, PDF, DOCX, XLSX tiles, voice note 00:14, call/video-call log cards; MODO NOCHE light→dark same-screen crossfade at 41.75–43.0 s (sky fade 41.3–43.5 s).
- **D – Novedades:** stories row, viewer, creator, explore channels, create-channel modal, channel view.
- **E – Comunidades:** `Vecinos del barrio`; General split (community chat list left + chat right), Avisos restricted composer with admin/creator-only notice, community list, whale crowd pose.
- **F – Llamadas:** call log (outgoing/incoming/answered/missed), missed filter, new-call contact picker, 4-person `Peña del barrio` voice call with real/illustrated avatars and speaking rings, 7-person `Familia` video call with all seven named tiles.
- **Ending:** LEVEL CLEAR / ¡NIVEL COMPLETADO!, 6/6 mundos, 7/7 en llamada, `¿CONTINUAR? SÍ`, “Privacidad primero. Cariño siempre.”, “Hecho en casa, para los nuestros.”, “Independiente por diseño.”, smooth fade to night blue with full HUD and final whale line.

## Known limitations / notes

- The project uses one HTML root per ratio (not sub-composition scenes) to keep the continuous HUD/ambient/chatbox timeline coherent; this produces non-blocking lint advisories noted above.
- Vertical check safe-area warnings are expected for edge-to-edge social exports; no errors.
- No Docker/local Postgres involved for this film task; captures were taken against the isolated Vite dev server and in-process mock backend.
- Renders are intentionally gitignored; keep or move them from `renders/` as needed.
