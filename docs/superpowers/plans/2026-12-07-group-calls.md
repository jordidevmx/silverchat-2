# Group Calls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make WhatsApp-style group calls inside `group` chats work on the existing LiveKit stack, with the 1:1 call migrated onto the same participant model.

**Architecture:** A new `call_participants` table owns per-person state; `calls` keeps the session row. Five incremental migrations replace `start_call`, add `join_call` / `decline_call` / `leave_call` / `heartbeat_call`, move the ring verdict and push fan-out to participants, and add heartbeat-based ghost cleanup. The client swaps its single-peer store for a per-identity map and renders a reusable participant grid.

**Tech Stack:** PostgreSQL (Supabase RLS, RPC, Realtime, pg_cron), Deno Edge Function (`livekit-token`), React 19 + Zustand + TanStack Query/Router, LiveKit client, CSS in `src/styles/`.

**Spec:** `docs/superpowers/specs/2026-12-07-group-calls-design.md`

## Global Constraints

- 8 joined participants maximum, enforced in SQL, never only in the UI.
- Groups with 20 members or fewer ring everyone; above 20 the initiator selects 1..7 people.
- Ring window 15 s (server clock, from `invited_at`); stale sweep at 20 s; ghost sweep at 45 s without heartbeat.
- The call is `ringing` until a non-initiator joins; `answered_at` is that first join; it ends when no `joined` row remains.
- Every call-table write goes through an RPC; `authenticated` keeps `SELECT` only.
- All new copy goes through `useCallText`; English keys, Spanish values; counts through `formatParticipantCount`.
- Colors only from semantic tokens (`--primary`, `--card`, `--foreground`, `--muted`, `--border`, `--destructive`) and `color-mix(in oklab, …)`; no hex/rgb literals.
- Transitions use `var(--ease-out)` and `var(--duration-fast|base)`; only `opacity`/`transform`; spatial motion inside `@media (prefers-reduced-motion: no-preference)`.
- Responsive via `@container` on the call surface, `100dvb` (never `100vh`/`100vw`), `env(safe-area-inset-*)`, 44 px touch targets under `pointer: coarse`, usable at 320 px.
- Reuse `Modal`, `CallModalShell`, `CallAvatar`, `CallVideo`, `CallControls`, `useCallText`; no new overlay primitives.
- No new dependencies.
- Frontend: no new `@supabase/supabase-js` or `@/lib/supabase` imports inside `*.tsx`; provider calls live in `src/features/calls/lib/`.
- All repository artifacts in English; interactive chat may be Spanish.

### Worktree setup

Run once in `.worktrees/group-calls`:

```bash
pnpm install --frozen-lockfile
powershell -File scripts/setup-supabase.ps1 -Staging
node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn
```

## Review Focus

1. A member already joined to another call receives a group invite: no ring, no push, no `ringing` row; they can join after leaving the other call.
2. A ninth person tries to join an 8-person group call: server rejects, no `joined` row is left behind, UI reports the call is full.
3. The initiator closes the tab mid-call: the heartbeat sweep marks them `left` within ~45 s and ends the call if nobody else is joined.
4. A 21-member group with 0 or 8 people selected: server rejects the start; the picker disables the start button.
5. The last two participants leave at the same time: exactly one terminal `calls` row, one timeline event, and a non-negative duration.

---

### Task 1: `call_participants` schema, indexes, RLS and MFA gating

**Files:**
- Create: `supabase/migrations/20261207120000_group_calls_participants.sql`
- Create: `supabase/tests/group_calls.sql`
- Modify: `supabase/migrations/20261116120000_calls_enhancements.sql` — do **not** edit; drop the index from the new migration instead.

**Interfaces:**
- Produces: table `public.call_participants(call_id, user_id, state, invited_at, joined_at, left_at, last_seen_at, decline_reason)`; partial unique index `uq_call_participants_joined`; RLS `call_participants_select`.

- [ ] **Step 1: Write the failing SQL suite**

Add to `supabase/tests/group_calls.sql` (start from the `pg_temp.assert_true` / `pg_temp.rejects` helpers copied from `supabase/tests/calls.sql`):

```sql
-- Fixtures: alice, bob, carol and dave (trigger-created profiles).
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('9a111111-1111-4111-8111-111111111111','gc-alice@example.test','{}'),
 ('9a222222-2222-4222-8222-222222222222','gc-bob@example.test','{}'),
 ('9a333333-3333-4333-8333-333333333333','gc-carol@example.test','{}'),
 ('9a444444-4444-4444-8444-444444444444','gc-dave@example.test','{}');

-- Table exists with the expected columns and indexes.
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM information_schema.columns
   WHERE table_schema='public' AND table_name='call_participants') = 8,
  'call_participants has 8 columns');
SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM pg_indexes
          WHERE tablename='call_participants'
            AND indexname='uq_call_participants_joined'),
  'partial unique index on joined exists');
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname='uq_calls_active_initiator'),
  'one-active-call-per-initiator index is gone');

-- authenticated cannot write: only SECURITY DEFINER RPCs do.
SELECT pg_temp.assert_true(
  NOT has_table_privilege('authenticated','public.call_participants','INSERT')
  AND NOT has_table_privilege('authenticated','public.call_participants','UPDATE')
  AND NOT has_table_privilege('authenticated','public.call_participants','DELETE'),
  'authenticated has no write privilege on call_participants');

-- A joined row for the same user in two calls violates the partial unique index.
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name)
SELECT '9ac00000-0000-4000-8000-000000000001', p.id, c.id, 'voice', 'answered', 'call_gc_1'
FROM public.profiles p, public.chats c LIMIT 1;
```

- [ ] **Step 2: Run it against Staging and watch it fail**

```bash
pnpm test:db --staging supabase/tests/group_calls.sql
```

Expected: FAIL — `relation "public.call_participants" does not exist`.

- [ ] **Step 3: Write the migration**

`20261207120000_group_calls_participants.sql`:

```sql
CREATE TABLE IF NOT EXISTS public.call_participants (
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('ringing','joined','left','declined','missed')),
  invited_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz,
  left_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  decline_reason text,
  PRIMARY KEY (call_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_call_participants_joined
  ON public.call_participants(user_id) WHERE state = 'joined';
CREATE INDEX IF NOT EXISTS idx_call_participants_user_state
  ON public.call_participants(user_id, state);
CREATE INDEX IF NOT EXISTS idx_call_participants_call_state
  ON public.call_participants(call_id, state);

ALTER TABLE public.call_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "call_participants_select" ON public.call_participants
  FOR SELECT TO authenticated
  USING (is_chat_member(call_id_to_chat(call_id), auth.uid()));

REVOKE ALL ON public.call_participants FROM anon, authenticated;
GRANT SELECT ON public.call_participants TO authenticated;

DROP INDEX IF EXISTS public.uq_calls_active_initiator;
```

Add a `public.call_id_to_chat(uuid) returns uuid` helper (stable, `search_path = ''`) or inline the subquery:

```sql
USING (EXISTS (
  SELECT 1 FROM public.calls c
  JOIN public.chat_members cm ON cm.chat_id = c.chat_id
  WHERE c.id = call_id AND cm.user_id = auth.uid()
));
```

Prefer the inline `EXISTS`; do not add a helper. Add `call_participants` to the MFA-gated table list following the `0004_auth_backup_codes.sql` pattern (restrictive policy requiring `public.auth_mfa_satisfied()`).

- [ ] **Step 4: Apply to Staging and run the suite**

```bash
node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn
pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f supabase/migrations/20261207120000_group_calls_participants.sql
pnpm exec supabase migration repair --status applied 20261207120000 --remote=gffdrrtatxdiucigtwdn --yes
pnpm test:db --staging supabase/tests/group_calls.sql
pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn
```

Expected: suite passes, `db lint` reports 0 errors.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261207120000_group_calls_participants.sql supabase/tests/group_calls.sql
git commit -m "feat(calls): add call_participants schema and RLS"
```

---

### Task 2: `start_call` for groups, selection rules and `active_call_in_chat`

**Files:**
- Create: `supabase/migrations/20261207120100_group_calls_start.sql`
- Modify: `supabase/tests/group_calls.sql`

**Interfaces:**
- Produces: `public.start_call(p_chat_id uuid, p_type call_type, p_user_ids uuid[]) RETURNS uuid`; compatibility `public.start_call(p_chat_id uuid, p_type call_type) RETURNS uuid` delegating with `NULL`; `public.active_call_in_chat(p_chat_id uuid)` returning `(id uuid, type call_type, status call_status, joined_count integer)`.

- [ ] **Step 1: Write failing SQL assertions**

```sql
-- Group of 3 (alice, bob, carol), started by alice.
-- Expect: 3 participant rows, alice joined, bob/carol ringing, call ringing.
-- 21-member group without p_user_ids -> error 'selection required'.
-- 21-member group with 8 ids -> error 'choose 1 to 7'.
-- Selection containing a non-member -> error 'not a member'.
-- Bob joined to another call -> bob gets no row.
-- community_chat -> error 'Calls are only supported in direct, self and group chats'.
-- direct chat -> exactly one ringing row and one joined row, as before.
-- active_call_in_chat returns joined_count 1 for the ringing call.
```

Write each as a `pg_temp.assert_true` or `pg_temp.rejects` case.

- [ ] **Step 2: Run and confirm failure**

```bash
pnpm test:db --staging supabase/tests/group_calls.sql
```

Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement the RPCs**

Keep the existing MFA gate, membership/active-chat checks and ordered advisory locks. Replace the direct-only chat-type check with `type IN ('direct','self','group')` and add:

```sql
IF v_chat_type = 'group' THEN
  IF EXISTS (SELECT 1 FROM call_participants WHERE user_id = auth.uid() AND state = 'joined') THEN
    RAISE EXCEPTION 'You are already in a call';
  END IF;
  IF (SELECT count(*) FROM chat_members WHERE chat_id = p_chat_id) > 21 THEN
    IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
      RAISE EXCEPTION 'Call selection required for groups this size';
    END IF;
    IF cardinality(p_user_ids) > 7 THEN
      RAISE EXCEPTION 'Choose 1 to 7 people';
    END IF;
  END IF;
  -- targets = p_user_ids or every other active member; validate membership,
  -- exclude anyone joined elsewhere, insert ringing rows,
  -- insert the initiator joined row.
END IF;
```

Direct/self keeps today's busy-recording branch. For `self`, insert the initiator row as `joined` and set `calls.status = 'answered'` with `answered_at = now()`.

`active_call_in_chat` is `SECURITY INVOKER`, membership-checked, and returns the single `ringing`/`answered` call with `count(*) FILTER (WHERE state='joined')`.

- [ ] **Step 4: Apply and run**

Same Staging sequence as Task 1 with the new migration file.

Expected: all assertions pass.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261207120100_group_calls_start.sql supabase/tests/group_calls.sql
git commit -m "feat(calls): start group calls with ring targets and capacity"
```

---

### Task 3: `join_call`, `decline_call`, `leave_call`, `heartbeat_call`

**Files:**
- Create: `supabase/migrations/20261207120200_group_calls_lifecycle.sql`
- Modify: `supabase/tests/group_calls.sql`

**Interfaces:**
- Produces: `join_call(p_call_id uuid)`, `decline_call(p_call_id uuid, p_reason text DEFAULT 'declined')`, `leave_call(p_call_id uuid, p_reason text DEFAULT 'hangup')`, `heartbeat_call(p_call_id uuid)`; replaces `mark_call_video` with a joined-participant check.

- [ ] **Step 1: Write failing assertions for the five Review Focus risks**

```sql
-- 1) Busy member: bob joined elsewhere -> start_call leaves him out (Task 2), and
--    join_call after he leaves the other call succeeds.
-- 2) Ninth joiner: eight joined rows -> join_call raises 'Call is full';
--    joined_count stays 8 and no row for the ninth user exists.
-- 3) Initiator ghost: heartbeat_call updates last_seen_at only for a joined row.
-- 3 cont.) Two last leavers in either order -> one 'ended', duration >= 0.
-- 4) Selection limits are asserted in Task 2; here assert 8 concurrent joins cap.
-- 5) First non-initiator join -> calls.status='answered', answered_at set,
--    other ringing rows become 'missed'.
-- decline on a group leaves status 'answered'; decline on a direct call ends it as 'declined'.
-- decline with p_reason='busy' on a direct call stores decline_reason='busy'.
-- mark_call_video by a ringing (not joined) user raises 'Not in this call'.
```

- [ ] **Step 2: Run and confirm failure**

```bash
pnpm test:db --staging supabase/tests/group_calls.sql
```

- [ ] **Step 3: Implement the four RPCs**

`join_call`:

```sql
-- MFA, membership, call not terminal, joined count < 8 (a reconnecting
-- joined caller passes), then upsert:
INSERT INTO call_participants(call_id,user_id,state,joined_at,last_seen_at)
VALUES (p_call_id, auth.uid(), 'joined', now(), now())
ON CONFLICT (call_id,user_id) DO UPDATE
  SET state='joined', joined_at=coalesce(call_participants.joined_at, now()),
      left_at=NULL, last_seen_at=now();
-- If the joiner is not the initiator and calls.status='ringing':
--   status='answered', answered_at=now();
--   UPDATE call_participants SET state='missed' WHERE call_id=... AND state='ringing'
--     AND user_id <> auth.uid() AND user_id <> (SELECT initiator_id FROM calls WHERE id=...);
```

Wrap the join in `pg_advisory_xact_lock(hashtextextended('call_join:' || p_call_id::text, 0))` so the count check and the insert cannot race.

`decline_call`: mark the caller's row `declined`; if the chat is `direct` or `self`, apply today's terminal patch (`status='declined'`, or `missed` with `decline_reason='busy'` when `p_reason='busy'`).

`leave_call`: mark `left`; then count remaining `joined` rows under the same advisory lock; `ringing` → `canceled`; `answered` → `ended` with `duration_seconds`.

`heartbeat_call`: `UPDATE … SET last_seen_at=now() WHERE call_id=$1 AND user_id=auth.uid() AND state='joined'`.

`mark_call_video`: requires `state='joined'` for `auth.uid()`.

- [ ] **Step 4: Apply and run**

Same Staging sequence with `20261207120200`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261207120200_group_calls_lifecycle.sql supabase/tests/group_calls.sql
git commit -m "feat(calls): add join, decline, leave and heartbeat RPCs"
```

---

### Task 4: Ring verdict, push fan-out and the timeline event payload

**Files:**
- Create: `supabase/migrations/20261207120300_group_calls_ring_push_event.sql`
- Modify: `supabase/tests/group_calls.sql`

**Interfaces:**
- Produces: `answerable_incoming_calls(...)` now returns `chat_type public.chat_type` and `chat_name text` in addition to the current columns; `private.resolve_call_push_targets` per ringing participant; `call:v1:` payload gains `chatType` and `joinedCount`.

- [ ] **Step 1: Write failing assertions**

```sql
-- Only the participant with state='ringing' inside invited_at + 15s sees the call.
-- The initiator never sees it; a joined participant never sees it.
-- After the first join, the remaining ringing rows are 'missed' and disappear.
-- chat_type/chat_name are returned for a group call.
-- resolve_call_push_targets returns one row per ringing participant (group)
--   and one row for the callee (direct).
-- A terminal group call writes exactly one call:v1: message whose payload
--   contains chatType 'group' and joinedCount 2.
```

- [ ] **Step 2: Run and confirm failure**

```bash
pnpm test:db --staging supabase/tests/group_calls.sql
```

- [ ] **Step 3: Implement**

Rewrite `answerable_incoming_calls` as `SECURITY INVOKER` joining `call_participants`, with `GREATEST(0, CEIL(EXTRACT(EPOCH FROM (p.invited_at + interval '15 seconds' - now())) * 1000))` and `JOIN chats` for `type`/`name`.

Rewrite `private.resolve_call_push_targets` so a group call enumerates `call_participants.state='ringing'` (skip the initiator), while direct keeps today's recipient lookup. Keep the block filter out of group targets (decision 10).

Extend `handle_call_event`'s `jsonb_build_object` with `'chatType', v_chat_type, 'joinedCount', v_joined_count`, where `v_joined_count` counts `call_participants.state='joined'` at terminal time.

- [ ] **Step 4: Apply and run**

Same Staging sequence with `20261207120300`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261207120300_group_calls_ring_push_event.sql supabase/tests/group_calls.sql
git commit -m "feat(calls): ring verdict, push fan-out and group event payload"
```

---

### Task 5: Ring-window sweep and ghost-participant cleanup

**Files:**
- Create: `supabase/migrations/20261207120400_group_calls_cleanup.sql`
- Modify: `supabase/tests/group_calls.sql`

**Interfaces:**
- Produces: rescheduled `cleanup_stale_calls` (20 s ring window, terminal as today) and new `cleanup_ghost_call_participants` (marks `joined` rows with `last_seen_at < now() - 45s` as `left`, then ends emptied `answered` calls).

- [ ] **Step 1: Write failing assertions**

```sql
-- A ringing call older than 20s with no joined participant -> missed.
-- A group call whose only joined participant has last_seen_at 60s ago:
--   the ghost becomes 'left', calls.status='ended', ended_reason='network_lost'.
-- A call with a fresh heartbeat keeps its joined row and stays answered.
```

- [ ] **Step 2: Run and confirm failure**

```bash
pnpm test:db --staging supabase/tests/group_calls.sql
```

- [ ] **Step 3: Implement both cron jobs**

Keep the existing job name for the ring sweep (`cron.unschedule` then `cron.schedule('cleanup_stale_calls', '* * * * *', …)`), now also requiring that no `joined` participant exists. Add `cron.schedule('cleanup_ghost_call_participants', '* * * * *', …)` with the two statements described above, using `pg_advisory_xact_lock` per call before ending it.

- [ ] **Step 4: Apply and run**

Same Staging sequence with `20261207120400`. Verify `SELECT jobname FROM cron.job` shows both jobs.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261207120400_group_calls_cleanup.sql supabase/tests/group_calls.sql
git commit -m "feat(calls): sweep stale rings and ghost participants"
```

---

### Task 6: `livekit-token` for participants, late join and long group calls

**Files:**
- Create: `supabase/functions/livekit-token/logic.ts`
- Modify: `supabase/functions/livekit-token/index.ts`
- Create: `tests/livekit-token-logic.test.ts`

**Interfaces:**
- Produces: `MAX_JOINED_PARTICIPANTS = 8`; `decideToken(input: TokenInput): TokenVerdict`; `tokenTtl(scope: "direct" | "group"): string`.

```ts
export interface TokenInput {
  callStatus: string;
  callScope: "direct" | "group" | "self";
  participantState: "ringing" | "joined" | "left" | "declined" | "missed" | null;
  joinedCount: number;
  isChatMember: boolean;
}
export type TokenVerdict =
  | { ok: true; ttl: string }
  | { ok: false; status: number; error: string };
```

- [ ] **Step 1: Write the failing test**

```ts
test("a ringing participant gets a token", () => {
  assert.deepEqual(
    decideToken({ callStatus: "ringing", callScope: "group", participantState: "ringing", joinedCount: 3, isChatMember: true }),
    { ok: true, ttl: "4h" },
  );
});
test("a ninth joiner is rejected", …);        // joinedCount 8, state 'ringing' → 409
test("a joined caller may reconnect when full", …); // state 'joined', count 8 → ok
test("a non-member and a terminal call are rejected", …);
test("ttl is 15m for direct and 4h for group", …);
```

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/livekit-token-logic.test.ts
```

- [ ] **Step 3: Implement `logic.ts` and rewrite the function**

`index.ts` loads the call, its chat type and the caller's participant row with the secret client, computes `joinedCount`, and calls `decideToken`. Remove the `callAge > 5 * 60 * 1000` rejection. Use `tokenTtl(scope)` for the `AccessToken` `ttl`.

- [ ] **Step 4: Run the test and the existing edge-function key test**

```bash
node --experimental-strip-types --test tests/livekit-token-logic.test.ts tests/edge-function-keys.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/livekit-token tests/livekit-token-logic.test.ts
git commit -m "feat(calls): participant-aware LiveKit tokens with late join"
```

---

### Task 7: Move the direct client onto the RPCs

**Files:**
- Create: `src/features/calls/lib/callRpc.ts`
- Modify: `src/features/calls/lib/startCallRpc.ts`, `src/features/calls/lib/callActions.ts`, `src/features/calls/lib/callState.ts`, `src/features/calls/hooks/useIncomingCall.ts`, `src/features/calls/hooks/useStartCall.ts`
- Modify: `tests/calls-start-rpc.test.ts`, `tests/calls-state.test.ts`

**Interfaces:**
- Produces: `invokeJoinCall(client, callId)`, `invokeDeclineCall(client, callId, reason)`, `invokeLeaveCall(client, callId, reason)`, `invokeHeartbeatCall(client, callId)`, `invokeStartCall(client, { p_chat_id, p_type, p_user_ids? })`; `acceptIncomingCall()`, `declineIncomingCall(reason)`, `hangupActiveCall(reason)`, `busyRejectCall(callId)`, `markCallVideo(callId)` keep their names.
- Removes: `updateCall`, `preconditionFor`, `hangupPatch`, `reconcileRacingPatch` and their tests; the server now owns those races.

- [ ] **Step 1: Write the failing test**

Extend `tests/calls-start-rpc.test.ts` with an assertion that `invokeStartCall(client, { p_chat_id, p_type, p_user_ids: ["b"] })` POSTs `/rest/v1/rpc/start_call` with `p_user_ids: ["b"]`, and add a test that `invokeJoinCall` posts to `/rest/v1/rpc/join_call` with `p_call_id`.

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-start-rpc.test.ts
```

- [ ] **Step 3: Implement the wrappers and rewrite the actions**

`callRpc.ts` owns one receiver-bound invoker (`rpc.call(client, name, args)`), mirroring the `AUD-006` comment in `startCallRpc.ts`. `startCallRpc.ts` delegates to it. `callActions.ts` replaces `updateCall` with the RPCs:

- `acceptIncomingCall` → `invokeJoinCall`, then the `answered` phase.
- `declineIncomingCall(reason)` → `invokeDeclineCall(callId, reason)`, then reset.
- `hangupActiveCall(reason)` → disconnect the room, then `invokeLeaveCall(callId, reason)`, then reset.
- `busyRejectCall(callId)` → `invokeDeclineCall(callId, "busy")`.
- `markCallVideo` unchanged in shape.

Delete the lost-race reconciliation and its tests. Keep `mapRemoteEnd`, `noteText`, `canFinishLocally`, `decideIncomingCall` and the ring helpers.

- [ ] **Step 4: Run the call unit tests**

```bash
node --experimental-strip-types --test tests/calls-state.test.ts tests/calls-start-rpc.test.ts tests/calls-room-connection.test.ts tests/calls-presentation.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls tests/calls-*.test.ts
git commit -m "refactor(calls): route 1:1 lifecycle through participant RPCs"
```

---

### Task 8: Per-participant store, room map and selectors

**Files:**
- Modify: `src/features/calls/types.ts`, `src/features/calls/stores/callStore.ts`, `src/features/calls/lib/roomConnection.ts`
- Create: `src/features/calls/lib/callSelectors.ts`
- Create: `src/features/calls/lib/groupCall.ts`
- Create: `tests/calls-participants.test.ts`
- Modify: `tests/calls-room-connection.test.ts`

**Interfaces:**
- Produces:

```ts
export type CallScope = "direct" | "group" | "self";
export type ParticipantState = "ringing" | "joined" | "left" | "declined" | "missed";
export interface CallMember {
  id: string;
  profile: CallParticipant;
  videoTrack: RemoteVideoTrack | null;
  audioTrack: RemoteAudioTrack | null;
  cameraOn: boolean;
  micMuted: boolean;
  audioLevel: number;
  joinedAt: number | null;
}
// callStore: participants: Record<string, CallMember>; call.scope; call.title; chatType
export function primaryRemoteVideo(state: { participants: Record<string, CallMember> }): RemoteVideoTrack | null;
export function orderedMembers(state: { participants: Record<string, CallMember>; selfId: string | null }): CallMember[];
export function canJoinCall(joinedCount: number): boolean;
export function ringTargets(input: { members: string[]; selfId: string; selected: string[] | null }): { ok: true; targets: string[] } | { ok: false; reason: "selection-required" | "too-many" | "empty" | "not-member" };
```

- [ ] **Step 1: Write the failing unit tests**

```ts
test("orderedMembers puts self first and then orders by join time", …);
test("canJoinCall allows 7 and rejects 8", …);
test("ringTargets requires a selection above 20 members", …);
test("ringTargets rejects 8 selected ids and non-members", …);
test("primaryRemoteVideo ignores the local identity", …);
```

Extend `calls-room-connection.test.ts`: a `trackSubscribed` for a participant lands only in that participant's slot, and a disposed attempt still cannot write the map.

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-participants.test.ts tests/calls-room-connection.test.ts
```

- [ ] **Step 3: Implement**

`roomConnection.ts` keeps the `disposed` guards and maps by `participant.identity`. Remove `remoteVideoTrack`/`remoteAudioTrack`/`remoteAudioLevel` from the store; keep `localVideoTrack`, `localAudioTrack`, `isCameraEnabled` and `isMicEnabled`. Update every reader in the same task (see Task 10 for surfaces) — the build must typecheck at the end of Task 10, not here.

- [ ] **Step 4: Run the tests**

```bash
node --experimental-strip-types --test tests/calls-participants.test.ts tests/calls-room-connection.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls tests/calls-participants.test.ts tests/calls-room-connection.test.ts
git commit -m "feat(calls): per-participant call store and room wiring"
```

---

### Task 9: Reusable tile, grid and remote-audio components

**Files:**
- Create: `src/features/calls/components/CallParticipantTile.tsx`, `src/features/calls/components/CallMediaGrid.tsx`, `src/features/calls/components/CallRemoteAudio.tsx`
- Modify: `src/styles/calls.css`

**Interfaces:**
- Produces:

```tsx
export function CallParticipantTile({ member, isSelf, localTrack, className }: {
  member: CallMember; isSelf?: boolean; localTrack?: LocalVideoTrack | null; className?: string;
}): JSX.Element;
export function CallMediaGrid({ members, selfId, localTrack, isCameraEnabled }: {
  members: CallMember[]; selfId: string | null; localTrack: LocalVideoTrack | null; isCameraEnabled: boolean;
}): JSX.Element;
export function CallRemoteAudio({ track }: { track: RemoteAudioTrack | null }): JSX.Element;
```

- [ ] **Step 1: Write the failing test**

There is no DOM test harness, so pin the layout contract with a pure helper in `groupCall.ts`:

```ts
test("gridLayout(8) is 4x2 and gridLayout(3) is 2x2", …); // { columns: number; rows: number }
```

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-participants.test.ts
```

- [ ] **Step 3: Implement the components and CSS**

- `CallParticipantTile`: `<article class="call-tile" data-speaking={...}>` with `CallVideo` when a track exists, otherwise `CallAvatar mode="waveform"`; a footer with the name and a muted badge (`MicOff` icon + visually hidden label).
- `CallMediaGrid`: `<div class="call-grid" data-count={Math.min(count, 8)} data-layout={`${columns}x${rows}`}>`, container `container: call / inline-size`.
- `CallRemoteAudio`: `<audio ref>` with `autoPlay` and `track.attach(el)` / `track.detach(el)` in an effect, no controls, `aria-hidden`.
- CSS: count-based columns, `aspect-ratio: 16 / 9`, `object-fit: cover`, `min-inline-size: 0` on the name wrapper, safe-area padding on the control row, `@container` collapse below 36rem, transitions with `--ease-out`, tile entry inside `prefers-reduced-motion: no-preference`, accent via `color-mix(in oklab, var(--primary) …)`, muted badge contrast with `contrast-color(var(--primary))` + `--primary-foreground` fallback.

- [ ] **Step 4: Run the unit test and typecheck the new files**

```bash
node --experimental-strip-types --test tests/calls-participants.test.ts
pnpm exec tsc -b
```

Expected: the test passes; typecheck may still fail only in surfaces not yet updated by Task 10 — if so, update the imports in the same commit.

- [ ] **Step 5: Commit**

```bash
git add src/features/calls/components src/styles/calls.css src/features/calls/lib/groupCall.ts tests/calls-participants.test.ts
git commit -m "feat(calls): reusable participant grid, tile and remote audio"
```

---

### Task 10: Adapt the fullscreen, floating and banner surfaces

**Files:**
- Modify: `src/features/calls/components/ActiveCallModal.tsx`, `FloatingCallWindow.tsx`, `ActiveCallBanner.tsx`, `CallProvider.tsx`, `src/features/calls/hooks/useActiveCallControls.ts`

**Interfaces:**
- Consumes: `CallMediaGrid`, `CallParticipantTile`, `CallRemoteAudio`, `primaryRemoteVideo`, `orderedMembers`.
- Produces: the same export names; the direct layout is visually unchanged, the group layout is the grid.

- [ ] **Step 1: Write the failing presentation test**

Extend `tests/calls-presentation.test.ts` with the surface rule:

```ts
test("a group call with two remote videos uses the fullscreen surface", …);
test("a group call minimized uses the floating surface when any remote video exists", …);
```

Update `resolveActiveCallSurface` to take `remoteVideoCount` instead of a boolean and keep the direct behavior.

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-presentation.test.ts
```

- [ ] **Step 3: Implement**

- `ActiveCallModal`: for `scope !== "direct"`, render `CallMediaGrid` and `<CallRemoteAudio>` per member; for direct, keep today's single-video/PiP branch but source it from `primaryRemoteVideo`.
- `FloatingCallWindow` / `ActiveCallBanner`: use `call.title` and `formatParticipantCount(joinedCount)`, and the primary video for the thumbnail.
- `useActiveCallControls.toggleSpeaker`: iterate every member's `audioTrack` and call `setVolume`.
- `CallProvider`: derive `hasRemoteVideo` from `primaryRemoteVideo`.

- [ ] **Step 4: Run the call unit tests and typecheck**

```bash
node --experimental-strip-types --test tests/calls-presentation.test.ts tests/calls-room-connection.test.ts
pnpm exec tsc -b
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls/components src/features/calls/hooks src/features/calls/lib/callPresentation.ts tests/calls-presentation.test.ts
git commit -m "feat(calls): render group participants across call surfaces"
```

---

### Task 11: Start a group call from the chat header

**Files:**
- Create: `src/features/calls/components/CallMemberPicker.tsx`
- Modify: `src/features/calls/hooks/useStartCall.ts`, `src/features/messages/components/ChatHeader.tsx`, `src/features/calls/components/OutgoingCallModal.tsx`, `src/features/calls/lib/callEligibility.ts`
- Modify: `tests/calls-state.test.ts`

**Interfaces:**
- Consumes: `invokeStartCall`, `ringTargets`, `MAX_GROUP_PARTICIPANTS`.
- Produces: `startCall({ chatId, type, memberIds?: string[] })`; `getCallEligibility` accepts `type: "group"`; `CallMemberPicker` renders candidates from `chat.members` minus self.

- [ ] **Step 1: Write the failing test**

```ts
test("group chats are callable when active and not read-only", …);
test("community chats remain unsupported", …);
test("a 21-member group requires a selection before starting", …);
```

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-state.test.ts
```

- [ ] **Step 3: Implement**

- `callEligibility`: allow `type === "group"`; keep `community_chat` unsupported.
- `useStartCall`: pass `p_user_ids` when provided; resolve `title`/`scope` from the chat (`group` → chat name, `direct` → peer name).
- `ChatHeader`: show the call button for `group`; above 20 members open `CallMemberPicker` (native `Modal`, a searchable checkbox list, "Start call" disabled unless 1..7 selected); at or below 20 start directly.
- `OutgoingCallModal`: group copy ("Calling {n} people…") and the group avatar.

- [ ] **Step 4: Run the tests and typecheck**

```bash
node --experimental-strip-types --test tests/calls-state.test.ts
pnpm exec tsc -b
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls src/features/messages/components/ChatHeader.tsx tests/calls-state.test.ts
git commit -m "feat(calls): start group calls with member picker"
```

---

### Task 12: Group ring, busy decline and the late-join banner

**Files:**
- Modify: `src/features/calls/types.ts`, `src/features/calls/hooks/useIncomingCall.ts`, `src/features/calls/components/IncomingCallModal.tsx`, `src/features/calls/components/CallProvider.tsx`
- Create: `src/features/calls/hooks/useActiveGroupCall.ts`, `src/features/calls/hooks/useCallHeartbeat.ts`, `src/features/calls/lib/activeGroupCall.ts`, `src/features/calls/components/JoinCallBanner.tsx`
- Modify: `src/routes/_authenticated.chats.$chatId.tsx`
- Modify: `tests/calls-state.test.ts`

**Interfaces:**
- Produces:

```ts
export interface IncomingCallVerdict { /* current fields */ chat_type: "direct" | "group" | "self"; chat_name: string | null }
export interface ActiveChatCall { id: string; type: CallType; joinedCount: number }
export function fetchActiveCallInChat(client: SupabaseClient, chatId: string): Promise<ActiveChatCall | null>; // calls active_call_in_chat
export function shouldShowJoinBanner(input: { chatType: string; phase: CallPhase; joinedCount: number }): boolean;
export function useActiveGroupCall(chatId: string): { call: ActiveChatCall | null };
```

- [ ] **Step 1: Write the failing tests**

```ts
test("the join banner shows in a group when idle and there is room", …);
test("the join banner hides at 8 joined", …);
test("the join banner never shows for direct chats or while already ringing", …);
test("a group verdict rings with the group title and the initiator subtitle", …);
```

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-state.test.ts
```

- [ ] **Step 3: Implement**

- `useIncomingCall`: for `chat_type === "group"`, `enterIncomingCall` with `scope: "group"`, `title: chat_name`, `other` = initiator profile; keep the direct peer resolution.
- Busy: `busyRejectCall` now calls `decline_call` with `"busy"`; the modal never renders.
- `useCallHeartbeat`: `setInterval(15_000)` calling `invokeHeartbeatCall` while the phase is `answered`, cleared on unmount.
- `activeGroupCall.ts`: realtime subscription on `calls` for the chat plus an initial `active_call_in_chat` read, invalidated on INSERT/UPDATE.
- `JoinCallBanner`: rendered in the route's `banners` slot; join button calls `invokeJoinCall` then `joinCall`-style store entry; full state rendered as a disabled "Call is full".
- Call `useCallHeartbeat()` once inside `ActiveCallSession`.

- [ ] **Step 4: Run the tests and typecheck**

```bash
node --experimental-strip-types --test tests/calls-state.test.ts
pnpm exec tsc -b
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls src/routes/_authenticated.chats.$chatId.tsx tests/calls-state.test.ts
git commit -m "feat(calls): group ring, busy decline and late join banner"
```

---

### Task 13: History, timeline labels and bilingual copy

**Files:**
- Create: `src/features/calls/lib/participantCount.ts`
- Modify: `src/features/calls/lib/callEvent.ts`, `src/features/calls/lib/callState.ts`, `src/features/calls/hooks/useCalls.ts`, `src/features/calls/components/CallLogItem.tsx`, `src/features/calls/components/CallsPage.tsx`, `src/features/calls/components/CallEventCard.tsx`, `src/features/calls/i18n.ts`
- Create: `tests/calls-participant-count.test.ts`
- Modify: `tests/calls-state.test.ts`

**Interfaces:**
- Produces: `formatParticipantCount(count: number, language: Language): string`; `CallLogEntry` gains `chatType/chatName/chatAvatar/participantCount`, `other` becomes optional; `CallEventModel` gains `chatType?: "direct" | "group" | "self"`, `joinedCount?: number`.

- [ ] **Step 1: Write the failing tests**

```ts
test("1 participant is singular in English and Spanish", …);
test("0 and 5 participants use the plural form in both languages", …);
test("a group call event parses chatType and joinedCount and has no direction arrow", …);
test("a direct call event keeps outgoing/incoming", …);
```

- [ ] **Step 2: Run and confirm failure**

```bash
node --experimental-strip-types --test tests/calls-participant-count.test.ts tests/calls-state.test.ts
```

- [ ] **Step 3: Implement**

- `formatParticipantCount` using `Intl.PluralRules(language)` with `one`/`other` forms.
- `parseCallEvent` accepts the optional new fields; malformed payloads still fall back safely.
- `useCalls` includes `group` calls, maps `chatName`/`chatAvatar` from the joined `chats` row, and computes `participantCount` from a `call_participants(count)` aggregate filtered to ever-joined (`state IN ('joined','left')`).
- `CallLogItem`/`CallsPage`/`CallEventCard` render the group label and count, with search over the chat name.
- Add every new string to `i18n.ts` (en key, es value), including ARIA labels.

- [ ] **Step 4: Run the tests and typecheck**

```bash
node --experimental-strip-types --test tests/calls-participant-count.test.ts tests/calls-state.test.ts
pnpm exec tsc -b
```

- [ ] **Step 5: Commit**

```bash
git add src/features/calls tests/calls-participant-count.test.ts tests/calls-state.test.ts
git commit -m "feat(calls): group call history, event labels and copy"
```

---

### Task 14: End-to-end verification on Staging

**Files:**
- Create: `tests/group-calls-browser.mjs` (follow `tests/call-minimized-browser.mjs`)

**Interfaces:**
- Consumes: the running Staging stack, accounts A/B/C from the repository runbook.

- [ ] **Step 1: Write the browser suite**

Flow: A opens the group, starts a voice call, B joins, C joins late from the banner, A hangs up, B and C remain, C hangs up last; assert exactly one `call:v1:` event and a non-zero duration.

- [ ] **Step 2: Run it**

```bash
node tests/group-calls-browser.mjs
```

Expected: PASS on A/B/C.

- [ ] **Step 3: Manual responsive and theme pass**

Check 320/768/1440 px, light and dark, and blue/purple/red/orange/yellow/green; confirm no horizontal scroll, 44 px touch targets, visible focus rings, and that reduced motion removes tile movement.

- [ ] **Step 4: Run the whole focused test set**

```bash
node --experimental-strip-types --test tests/calls-*.test.ts tests/livekit-token-logic.test.ts
pnpm exec biome check src/features/calls tests/calls-*.test.ts tests/livekit-token-logic.test.ts
pnpm exec tsc -b
```

- [ ] **Step 5: Commit**

```bash
git add tests/group-calls-browser.mjs
git commit -m "test(calls): end-to-end group call coverage"
```

---

## Self-review notes

- Spec sections mapped: data model (Task 1), start/selection (Task 2), lifecycle (Task 3), ring/push/event (Task 4), heartbeat and sweeps (Task 5), token (Task 6), 1:1 migration (Task 7), store (Task 8), UI components and responsive/color/motion (Tasks 9–10), start UI (Task 11), ring/late join/busy (Task 12), history and copy (Task 13), verification (Task 14).
- Type names are introduced once: `CallScope`, `ParticipantState`, `CallMember`, `ActiveChatCall`, `TokenInput`, `TokenVerdict`.
- Review Focus items 1–2 are covered in Task 2/3 SQL, 3 in Task 5, 4 in Task 2/11, 5 in Task 3.
