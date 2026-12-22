# SilverChat — 90 s film spec

GOAL: Make a Spanish-speaking viewer feel that SilverChat is the warm, simple place where the people they love already are, and remember the name `silverchat.online`.

OUTPUT: HyperFrames, two masters: vertical 1080 × 1920 (root `index.html`, scenes in `compositions/v/`) and horizontal 1920 × 1080 (`compositions/horizontal.html`, scenes in `compositions/h/`), 30 fps, 90.000 s = 2700 frames. The horizontal files are excluded from the vertical project scan via `.hyperframesignore` and rendered explicitly with `-c compositions/horizontal.html`.

RENDERING: `npx hyperframes preview` / `check` / `snapshot` operate on the vertical project (`index.html`). The horizontal master is rendered with `npx hyperframes render -c compositions/horizontal.html -o renders/silverchat-90s-horizontal.mp4`; its single-file snapshot mode does not activate the root timeline, so visual audits of the horizontal master are done in project mode.

TIME: 90 s × 30 fps = 2700 frames. Music 100 BPM: 1 beat = 0.6 s = 18 frames; 5 beats = 3.0 s = 90 frames (E6 cuts and E6 accent hits land on every 5th beat: 39, 42, 45, 48, 51 s).

LOOK:
- Ground: `#0A0E14` flat, with a 5% opacity radial blue light behind the subject (no gradient mesh), 3% seeded grain overlay, 8% vignette.
- Ink: silver `#C9D1D9`; muted ink `#8B949E`; pure white `#FFFFFF` only inside the logo mark and captures.
- Accent: brand blue sampled from `public/logo.svg`: `#38BDF8 → #1E90FF → #0084FF`. Allowed on: the logo mark, one highlighted word per title, glow under the logo and phone captures, and the encryption highlight ring. Nowhere else.
- Display face: Sora 700/800, tracking −0.02em. Vertical titles 88–120 px (4.6–6.3% of height), line-height 1.05. Horizontal titles 76–104 px (7–9.6% of height). Highlighted word uses the blue gradient (text-clip) or `#38BDF8`.
- Body face: Manrope 500/600, vertical 42–46 px, horizontal 32–36 px, line-height 1.35, colour `#C9D1D9` at 85% or `#8B949E`. Floor: 28 px at 1080 short side; nothing meant to be read is smaller.
- Safe margins: 8% (86 px vertical / 154 px horizontal top-bottom on 1920; 86 px sides on 1080; 154 px sides / 86 px top-bottom on 1920 × 1080). Vertical copy containers are narrowed to x 192–888 (left 192, width 696) to clear the TikTok/Reels/Shorts UI checks; copy stays within y 288–1248.
- Medium: the real SilverChat product UI (captured from the running app against a mocked backend) as a floating phone/screen card with a 1 px `rgba(201,209,217,0.14)` hairline, 28–40 px corner radius, and a soft blue glow `0 0 80px rgba(30,144,255,0.22)`. No browser chrome, no device bezel.
- Type in the captures is Inter (the app's real face) — untouched.
- Logo: CSS recreation of `public/logo.svg`: 170 px circle (vertical) / 132 px (horizontal E10) filled with the blue gradient, white "S" in Manrope 800, halo `box-shadow: 0 0 60px rgba(56,189,248,0.45), 0 0 140px rgba(0,132,255,0.3)`; wordmark "Silver" white + "Chat" `#0084FF`, Sora 800 (vertical 104 px / horizontal 92 px); tagline 46 px vertical / 38 px horizontal, URL 52 px / 44 px, signature 32 px / 28 px.
- Captures (vertical): `assets/vertical/*.png` (1170 × 2532) shown at 70% of frame height (1344 px tall, 621 px wide) centred.
- Captures (horizontal): `assets/horizontal/*.png` (2880 × 1800, 16:10) shown whole at 1056 × 660 inside a rounded 34 px `shot-wrap` at right (left 768, top 210), paired with a left copy column (left 196, width 540; Sora 76 px titles, Manrope 34 px subs), never re-cropped from the vertical composition. Exceptions: E4 zooms the chats-list capture to 1288 × 805 inside the same wrap to enlarge the list, and E7 zooms toward the real encryption pill (`transform-origin: 55.3% 16.7%`, scale 1.0 → 2.6 → 2.65) with the verbatim caption in the left column. E1–E3 and E10 centre their copy on the 1920 × 1080 canvas (copy width 1400 / 1536).
- Background particles: 22 seeded 2–5 px dots, `#38BDF8` at 8–18% opacity, drifting 10–24 px over 6 s, only in E1, E2, E10.

MOTION:
- Entrances: `power3.out` 0.5–0.8 s; title blur 8 px → 0 in 0.22 s, opacity 0 → 1; per-word stagger 0.08 s for highlighted lines; no translate on landed titles.
- Camera (push-in): `power2.inOut`, 1.0 → 1.06 over a full scene; never on text.
- Exits: `power2.in`, 0.22–0.3 s, opacity → 0 (blur 0 → 6 px on text); 40–50% shorter than entrances.
- Cuts: hard cuts on the beat; E4 enters through a white flash (`flash-through-white` mechanic: white overlay opacity 1 → 0 in 0.45 s `power2.out` while the capture scales 1.06 → 1.0 and blur 10 px → 0).
- No bounce, no elastic, no `back.out`; no CSS `infinite`; no `transform` in CSS on GSAP-transformed elements; only `fromTo` in scene timelines.

SHOTS (vertical master; horizontal recomposes the same beats into 1920 × 1080 with copy in the free left/right zone):
- E1 0–6 s (frames 0–180): dark ground, 22 seeded particles drift; title "Habla con los tuyos." blurs in word by word (0.2 s + 0.08 s stagger), "los tuyos" in blue gradient; sub "Mensajes, llamadas y novedades en una sola app." fades in at 0.9 s. Hold to 5.8 s, text exits 5.8–6.0 s. Music: piano + pads enter under a 0.5 s fade-in.
- E2 6–13 s (180–390): CSS logo circle assembles 0.85 → 1.0 in 0.7 s `power3.out` with halo fading in; "S" lands; wordmark "SilverChat" tracks in from 0.08em to −0.02em over 0.8 s; tagline "Cerca de ti, siempre." at 8.6 s. Hold to 12.8 s. Music: piano + pads.
- E3 13–21 s (390–630): five grey HTML/CSS chat bubbles drift slowly upward behind a centred title "Conversaciones que se sienten cerca." (2 lines) + sub "Grupos, notas de voz y reacciones."; bubbles are abstract, no third-party logos or names. Music: soft pulse enters at 13.2 s.
- E4 21–27 s (630–810): white flash resolves; chats-list capture (`02-lista-chats.png`) centred at 70% height, push-in 1.0 → 1.06 over 5.6 s; title "Todos tus chats, en orden." + sub "Lo importante, a un vistazo." in the top safe zone. Music: pulse builds, riser into 27 s.
- E5 27–39 s (810–1170): conversation capture (`01-conversacion-familia.png`) push-in 1.0 → 1.06 over 11.5 s; at 30.8 s a blue glow ring pulses on the ❤️ reaction (one soft 0.7 s pulse); at 34.0 s a glow ring pulses on the voice note (0.8 s); title "Grupos, voz y reacciones." top, sub "Lo que importa, dicho a tu manera."; copy holds 27.4–38.6 s. Music: full build with beat.
- E6 39–51 s (1170–1530): four 3 s cuts on the beat, each a capture at 70% height with its own title + sub, 0.35 s entry:
  - 39–42 s: `03-llamada.png` — "Llamadas con los tuyos." / "Voz y vídeo, cuando lo necesitas."
  - 42–45 s: `04-historias.png` — "Novedades que compartir." / "Historias y canales, en un lugar."
  - 45–48 s: `05-canal.png` — "Canales que te mantienen al día." / "Sigue lo que te interesa."
  - 48–51 s: `06-comunidad.png` — "Comunidades que suman." / "Un espacio para cada grupo."
  Each cut lands on beat 65, 70, 75, 80 with a soft musical accent. Music: full build with beat.
- E7 51–61 s (1530–1830): conversation capture zooms 1.0 → 1.75 with transform-origin on the real encryption pill (`50% -7.9%` in the capture frame) over 0.9 s `power2.inOut`, landing the pill in the upper half of the phone; title "Cifrado de extremo a extremo." at the top of the safe zone + sub "Los mensajes están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos ni escucharlos." (verbatim from the app's real pill) below the zoomed shot, left-aligned at left 120 / width 660. Scrims keep the title and caption legible over the zoomed capture. Hold, slow 1.75 → 1.8 drift. Music: beat holds through 61 s, then drops.
- E8 61–71 s (1830–2130): group-info capture (`07-tarjeta-familia.png`) centred at 70% height, push-in 1.0 → 1.05. Copy 1 (61–65 s): "Tu grupo, a tu manera." / "Nombre, foto y descripción." Copy 2 (65–71 s): larger "Reúne a los tuyos." (116 px vertical / 104 px horizontal) in the top safe zone; capture slides down slightly (`y` 0 → 26 px in horizontal) as copy swaps. Music: warm drop — piano + pads, no drums.
- E9 71–80 s (2130–2400): montage of three captures — `02-lista-chats.png`, `05-canal.png`, `04-historias.png` — as three overlapping cards that step in at 71.0, 72.6 and 74.2 s, then a slow drift; title "Y esto es solo el principio." + badge "Demo en desarrollo" (pill, 1 px `#38BDF8` border, Manrope 700 34 px vertical / 30 px horizontal). Music: soft kick returns 71.0 s, snare/hats 75.8 s, riser 77–80 s.
- E10 80–90 s (2400–2700): logo + "SilverChat" wordmark with halo; tagline "Habla con los tuyos."; URL "silverchat.online" in blue; signature "© 2026 SilverChat"; particles drift. Impact lands at 80.0 s with the musical resolve; everything fades to black 89.0–90.0 s. Music: full warm resolve, fade-out 88.5–90.0 s.

BANNED: third-party brands or logos (Meta, WhatsApp, Messenger, Instagram); new privacy/security claims beyond the app's verbatim pill; voiceover; caption/subtitle tracks; CSS `infinite`; `setTimeout`/`requestAnimationFrame` clocks; unseeded `Math.random`; `Date.now()`; CSS `transform` on GSAP-animated elements; animating `display`/`visibility`/`autoAlpha` on a `.clip`; CDN fonts; placeholder or missing captures; bounce/elastic easing; text moving while read; everything fading in at once.

QA (frames to inspect):
- 0.5 s, 3 s: E1 title fully readable inside the safe zone, frame 0 not empty.
- 7.2 s, 11 s: logo circle clean, wordmark tracking settled, halo not blown out.
- 15 s, 19 s: E3 bubbles subtle, title readable over them.
- 21.1 s, 21.3 s, 24 s: white flash resolves into chats list; title clear.
- 29 s, 31.4 s, 34.5 s, 37 s: conversation capture legible; ❤️ ring at 31 s, voice-note ring at 34 s.
- 40 s, 43 s, 46 s, 49 s: four E6 cuts on beat with distinct captures and titles.
- 52.2 s, 55 s, 59 s: encryption pill readable at zoom; title and verbatim pill text readable.
- 62.5 s, 66 s, 69 s: group card capture; copy 1 → copy 2 swap clean.
- 72.5 s, 76 s, 79 s: three-card montage + "Demo en desarrollo" badge.
- 81 s, 86 s, 89.5 s: logo/wordmark/URL/signature; fade to black at 90 s.
- Phone-width sheet: every title readable at 360 px wide.
- Horizontal: 1920 × 1080 checks for each scene with copy in the free zone, no overlap with the capture's key UI.
