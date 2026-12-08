# Group calls — design

## Intent

Calls are 1:1 only today; `start_call` rejects anything that is not a `direct`
or `self` chat and the roadmap defers group calls to "Fase 2". A six-person
friend group cannot talk together inside the app.

The product owner chose the WhatsApp shape (A1): pressing call in a group chat
rings the members, whoever answers joins the same LiveKit room, the call lives
until the last participant leaves, and someone who did not answer can still
join from the chat while the call is active.

## Goals

- Group calls in `chats.type = 'group'`; the 1:1 call is unchanged from the
  user's point of view.
- Hard cap of 8 joined participants, enforced server-side.
- Groups with <= 20 members ring every member at once. Above 20 the initiator
  picks who to ring (up to 7, because the initiator occupies one slot).
- Voice by default; enabling a camera promotes the call to video through the
  existing `mark_call_video`.
- Late join while the call is active and has capacity.
- A member busy in another call does not block the group call: they are not
  rung and may join later if they free up.
- The call ends when the last joined participant leaves.
- If nobody answers within the ring window, the call is canceled.
- One canonical implementation: the direct 1:1 call becomes the two-participant
  case of the same model.

## Non-goals

Ad-hoc calls with contacts outside a chat, permanent Discord-style voice rooms,
screen share, recording, background blur, call waiting, voicemail, and calls in
`community_chat`.

## Anti-goals

- Two divergent code paths for direct and group calls.
- Client-authoritative participant state: a client must not be able to mark
  other people joined or left.
- Any chat member being able to answer or end another person's participation.
- Ringing someone already joined to another call.
- More than 8 joined participants.

## Decisions

1. 8 joined in total: the initiator plus up to 7 invitees.
2. Declining a direct call still hangs it up immediately, as today. In a group,
   declining only removes the decliner's row.
3. `uq_calls_active_initiator` is dropped; "busy" is decided by
   `call_participants.state = 'joined'`.
4. No client writes to call tables. `UPDATE` on `calls` is revoked from
   `authenticated` in the same change that migrates the direct client to the
   RPCs.
5. Ghost participants: a heartbeat every 15 s plus a cron that marks joined
   rows older than 45 s as left and ends the call when it empties.
6. Late join is open to any current chat member while capacity remains. The
   > 20 selector decides who is rung, not who may join.
7. History shows every group call to every current chat member, labeled
   "Group call · N participants · 4:12", with no incoming/outgoing arrow.
   N counts distinct users who ever joined.
8. Group calls always start in voice. There is no group video-call button.
9. A self chat call is answered immediately, initiator only.
10. Blocks do not filter group ringing or push. Blocked members coexist in the
    group; 1:1 blocking behavior and message push suppression stay as today.

## Data model

New table `public.call_participants`:

| column | type | notes |
|---|---|---|
| `call_id` | `uuid NOT NULL` | FK `calls(id)` ON DELETE CASCADE |
| `user_id` | `uuid NOT NULL` | FK `profiles(id)` ON DELETE CASCADE |
| `state` | `text NOT NULL` | `ringing`, `joined`, `left`, `declined`, `missed` |
| `invited_at` | `timestamptz NOT NULL DEFAULT now()` | ring window base |
| `joined_at` | `timestamptz NULL` | first join |
| `left_at` | `timestamptz NULL` | |
| `last_seen_at` | `timestamptz NOT NULL DEFAULT now()` | heartbeat |
| `decline_reason` | `text NULL` | |

- PK `(call_id, user_id)`, partial UNIQUE `(user_id) WHERE state = 'joined'`,
  indexes `(user_id, state)` and `(call_id, state)`.
- `calls` gains no columns. `status` keeps its meaning: `ringing` means no
  non-initiator has joined yet; `answered` means one has; `answered_at` is the
  first non-initiator join. This preserves the 15 s ring window and the
  existing stale-call sweep semantics.

## RPCs

All are `SECURITY DEFINER`, MFA-gated through `public.auth_mfa_satisfied()`,
with a fixed `search_path`.

| RPC | Rules |
|---|---|
| `start_call(p_chat_id uuid, p_type call_type, p_user_ids uuid[])` | Member of an active chat; type `direct`, `self` or `group`. Direct keeps today's behavior. Group: the initiator must not be joined elsewhere; invite all active members when the group has <= 20 members, otherwise require 1..7 valid `p_user_ids`; skip members already joined elsewhere; insert `ringing` rows plus the initiator's `joined` row; the call stays `ringing`. Ordered advisory locks over the participating member ids. |
| `start_call(p_chat_id uuid, p_type call_type)` | Compatibility wrapper that calls the 3-arg version with `NULL`, so a client deployed before the new one keeps working during rollout. |
| `join_call(p_call_id uuid)` | Member of the chat; call `ringing` or `answered`; joined count < 8. Upserts the caller's row to `joined` (late join, re-join). On the first non-initiator join: `status = 'answered'`, `answered_at = now()`, and every other `ringing` row becomes `missed`. |
| `decline_call(p_call_id uuid)` | Sets the caller's row to `declined`. Direct and self calls end as `declined`, preserving today's UX. Group calls continue. |
| `leave_call(p_call_id uuid, p_reason text)` | Sets the caller's row to `left`. If no `joined` rows remain: `ringing` becomes `canceled`; `answered` becomes `ended` with `duration_seconds = now() - answered_at`. Advisory lock per call. |
| `heartbeat_call(p_call_id uuid)` | Updates `last_seen_at` on the caller's `joined` row. |
| `mark_call_video(p_call_id uuid)` | As today, but requires the caller to be joined. |

## Security

- `call_participants`: `SELECT` for members of active chats (Realtime can drive
  the UI); `INSERT`, `UPDATE` and `DELETE` are revoked from `authenticated`.
  Only the RPCs write.
- `calls`: `UPDATE` is revoked from `authenticated`; lifecycle goes through RPCs.
- Both tables are added to the MFA-gated table list used by the `0004` pattern.
- This closes two current holes: any chat member can no longer write the call
  row, and nobody can mark another person as joined.

## Ringing, push and the timeline event

- `answerable_incoming_calls` joins `call_participants` on
  `(call_id, user_id = auth.uid())` with `state = 'ringing'`, computes the
  window from `invited_at`, and returns only non-terminal calls. It also
  returns `chat_type` and `chat_name` so the client renders a group ring
  without a second round trip.
- `private.resolve_call_push_targets` emits one target per `ringing`
  participant for a group; direct behavior is unchanged.
- `handle_call_event` adds `chatType` and `joinedCount` to the `call:v1:`
  payload. Existing fields do not change, so the current parser keeps working.
- `livekit-token`: accept when the caller has a `ringing` or `joined`
  participant row; remove the 5-minute creation cap; TTL 15 minutes for direct
  and 4 hours for group, bound to the room; reject a new joiner when 8 are
  already joined, but allow a reconnecting joined participant.

## Client architecture

- `callStore` replaces the single remote tracks with
  `participants: Record<identity, CallMember>` keyed by the LiveKit identity
  (the user id), where `CallMember` holds the profile, video and audio tracks,
  camera/mic state, audio level and join time. `call` gains `scope` and `title`.
- `roomConnection` maps `participantConnected` / `participantDisconnected` /
  `trackSubscribed` / `trackUnsubscribed` / `trackMuted` / `trackUnmuted` /
  `activeSpeakersChanged` into the map by identity, keeping the existing
  per-attempt `disposed` guards.
- Remote audio is attached through one hidden `<audio>` element per remote
  participant so the speaker toggle can set the volume on every track.
- `heartbeat_call` is sent every 15 s while a room is connected and stops on
  leave.
- `useCalls` includes group calls; `CallLogEntry` gains `chatType`,
  `chatName`, `chatAvatar` and `participantCount`; `other` becomes optional for
  group rendering.

## UI, design system and reuse

New reusable components:

- `CallMediaGrid` — layout by participant count; used by the fullscreen modal
  and the expanded floating window.
- `CallParticipantTile` — video when the participant publishes a camera,
  otherwise `CallAvatar` plus the audio waveform; name and muted-microphone
  badge. Used by the grid, the floating window and the banner.
- `CallRemoteAudio` — one hidden `<audio>` per remote participant.
- `CallMemberPicker` — the > 20 selector, built on the existing native `Modal`.

Reused as-is: `Modal`, `CallModalShell`, `CallAvatar`, `CallVideo`,
`CallControls`, `useCallText`. No new custom overlays.

Responsive:

- `container: call / inline-size` on the call surface; `@container` decides
  columns from the real component size, not the viewport.
- Count-based layout: 1 → 1×1; 2 → 2×1 (stacked when narrow); 3–4 → 2×2;
  5–6 → 3×2; 7–8 → 4×2, collapsing to fewer columns on narrow containers.
- Tiles reserve space with `aspect-ratio` and use `object-fit: cover`.
  `min-inline-size: 0` on the name container so long names truncate instead of
  overflowing.
- Fullscreen uses `100dvb`, never `100vh` or `100vw`. Controls and the PiP use
  `env(safe-area-inset-*)`. Layout survives 320 px without clipping.
- Touch targets are at least 44 px under `pointer: coarse` and 24 px otherwise.
- `text-wrap: balance` on call titles; headings are never ellipsized.

Dynamic color:

- No hard-coded colors. Everything derives from `--primary`, `--card`,
  `--foreground`, `--muted`, `--border`, `--destructive`, and
  `color-mix(in oklab, var(--primary | --neon) N%, transparent)` for glows,
  matching `calls.css`.
- Light and dark come from the existing `data-theme` tokens; the glass
  over-video overrides stay as they are.
- Every theme (blue, purple, red, orange, yellow, green) works with no new CSS
  because the accent is `--primary`/`--neon`.
- Text on dynamic accent backgrounds uses `color: contrast-color(var(--primary))`
  with `--primary-foreground` as the fallback outside `@supports`.
- State is never conveyed by color alone: muted microphone and camera-off carry
  an icon and an accessible label.

Motion:

- Transitions use `var(--ease-out)` with `var(--duration-fast | base)` and
  animate only `opacity` and `transform`.
- Tile entry, layout changes and the banner appear inside
  `@media (prefers-reduced-motion: no-preference)`; color transitions stay
  enabled.
- Grid changes animate position without reordering the DOM, so tab order stays
  stable.
- No flashing, and no automatic animation longer than 5 s without a way to stop
  it.

Text:

- All new copy goes through `useCallText` (English key, Spanish value),
  including ARIA labels.
- Counts use `formatParticipantCount(count, language)` backed by
  `Intl.PluralRules`, shared by history, the event and the modals.
- Names come from `chat.members` and profiles; no hand-concatenated strings.

## Phases

1. **Server**: migration (table, indexes, RPCs, RLS, MFA list, ghost cron,
   event trigger, push targets), `livekit-token`, SQL suites. Migrate the
   direct client to the new RPCs while keeping today's 1:1 UI. Green on
   Staging.
2. **Group UI**: participant store, `roomConnection` map, grid, picker,
   late-join banner, history and the header button.
3. **Polish**: active-speaker spotlight, per-participant indicators, history
   filters.

## Verification

- **SQL**: creation and ring fan-out; cap 8; > 20 requires a 1..7 selection;
  busy exclusion; join promotes to answered and stops the remaining rings;
  decline does not end a group but ends a direct call; last leaver ends;
  ring-window and ghost sweeps; participant RLS (a member cannot write another
  row); token acceptance rules.
- **Unit**: participant state machine, ring window, capacity and selection
  rules, `roomConnection` map with fakes, event parsing with the new fields,
  `formatParticipantCount`.
- **Browser (Staging, accounts A/B/C)**: A starts, B and C join (C late), A
  leaves, B and C stay, the last one hangs up and exactly one event is
  written. Check 320 px, 768 px and 1440 px, light and dark, and all six
  themes.
- **Accessibility**: full keyboard use of the grid and picker, focus not
  obscured by the control bar, 4.5:1 contrast, accessible names on icon
  buttons.
