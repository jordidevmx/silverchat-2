# Timeline Gap Convention and Real Group Call Participants Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every in-chat timeline element one shared vertical gap, and make group call cards show the real attendees of that call instead of every chat member.

**Architecture:** The message timeline becomes a flex column whose `gap` token is the single source of vertical spacing. Group call events resolve participants from `call_participants` in one batched query plus visible profiles, then render only those attendees.

**Tech Stack:** React 19, TanStack Query, Supabase/PostgREST, CSS custom properties, Node test runner, Playwright browser suites.

**Spec:** `docs/superpowers/plans/2026-12-18-timeline-gap-call-participants.md` (approved in the originating conversation).

## Global Constraints

- One gap for all timeline entries: `--timeline-gap: 12px`; no grouped/date/unread exceptions.
- Avatar strip includes the initiator plus other real attendees, up to two avatars, with a real `+N`; the count stays `joinedCount`.
- Never derive call participants from `chat.members`.
- No database migration; reuse `call_participants` and its existing RLS/indexes.
- No new user-facing copy; no i18n catalog changes.
- Follow `modern-web-guidance` before UI edits, and verify 375/768/1280 widths.

---

### Task 1: Shared timeline gap convention

**Files:**
- Modify: `src/styles/globals.css`
- Modify: `src/styles/messages.css`
- Modify: `src/styles/calls.css`
- Modify: `src/features/messages/components/MessageList.tsx`
- Modify: `docs/ui-foundation.md`
- Test: `tests/call-events-browser.mjs`

**Interfaces:**
- Produces: CSS token `--timeline-gap: 12px`; `.message-list` is a flex column with `gap: var(--timeline-gap)`; every direct child of `.message-list` is one timeline entry.

- [ ] **Step 1: Write the failing browser assertion**

Add a helper in `tests/call-events-browser.mjs` that reads the vertical gap between consecutive direct children of `.message-list` and asserts every gap equals `12` at 1280, 768 and 375 CSS px, including a call-event row and a grouped message pair. Run the suite and confirm it fails against the current per-element margins.

- [ ] **Step 2: Run the browser suite to verify it fails**

Run: `node tests/call-events-browser.mjs`
Expected: FAIL on the new gap assertion because `.call-event-row` has only `padding-block: 2px`.

- [ ] **Step 3: Implement the convention**

Add `--timeline-gap: 12px` to the token block in `globals.css`. In `MessageList.tsx`, replace the per-message `<div key>` wrapper with `<Fragment key>` so date separators, unread markers and message rows are direct children. In `messages.css`, make `.message-list` `display: flex; flex-direction: column; gap: var(--timeline-gap);`, make direct children `flex: none; min-inline-size: 0`, and remove external vertical margins/padding from `.message-row`, `.message-row.grouped`, `.message-date`, `.message-unread`, `.message-system`, `.conversation-start-stack`, `.conversation-start`, `.message-loading`, `.message-load-error`. In `calls.css`, remove `.call-event-row`'s `padding-block`. Document the rule in `docs/ui-foundation.md`.

- [ ] **Step 4: Run the browser suite to verify it passes**

Run: `node tests/call-events-browser.mjs`
Expected: PASS, including the gap assertions at all three widths.

- [ ] **Step 5: Commit**

```bash
git add src/styles/globals.css src/styles/messages.css src/styles/calls.css src/features/messages/components/MessageList.tsx docs/ui-foundation.md tests/call-events-browser.mjs
git commit -m "feat(messages): use one vertical gap for every timeline entry"
```

### Task 2: Real group call participants data layer

**Files:**
- Modify: `src/features/calls/lib/callParticipantsQuery.ts`
- Modify: `src/features/calls/lib/callEvent.ts`
- Create: `src/features/calls/hooks/useCallEventParticipants.ts`
- Test: `tests/call-events.test.ts`

**Interfaces:**
- Produces: `fetchCallParticipants(callIds: string[]): Promise<Map<string, string[]>>`
- Produces: `useCallEventParticipants(callIds: string[], enabled: boolean): Map<string, CallParticipant[]>`
- Produces: `selectCallEventParticipants(participants: CallParticipant[], limit = 2): { visible: CallParticipant[]; extra: number }`

- [ ] **Step 1: Write failing unit tests for participant selection**

In `tests/call-events.test.ts`, assert: two real attendees render two visible avatars and `extra === 0` even when the group has four members; five attendees render two visible and `extra === 3`; the initiator is kept when present; an empty list renders none.

- [ ] **Step 2: Run the unit test to verify it fails**

Run: `node --experimental-strip-types --test tests/call-events.test.ts`
Expected: FAIL because `selectCallEventParticipants` does not exist.

- [ ] **Step 3: Implement the pure selector**

Add `selectCallEventParticipants` to `callEvent.ts`; it slices the first `limit` participants, never filters the initiator, and returns `extra = max(0, participants.length - visible.length)`.

- [ ] **Step 4: Run the unit test to verify it passes**

Run: `node --experimental-strip-types --test tests/call-events.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement the batched data layer**

Add `fetchCallParticipants` to `callParticipantsQuery.ts`: one `call_participants` query for all call ids, states `joined`/`left`, columns `call_id, user_id, joined_at`, ordered by `joined_at`, returning ordered unique user ids per call. Add `useCallEventParticipants` using one TanStack Query per batch plus `read_profiles_visible` for the unique user ids; `staleTime: Infinity`; errors return an empty map.

- [ ] **Step 6: Run the focused suite and commit**

Run: `pnpm test`
Expected: 0 failures.

```bash
git add src/features/calls/lib/callParticipantsQuery.ts src/features/calls/lib/callEvent.ts src/features/calls/hooks/useCallEventParticipants.ts tests/call-events.test.ts
git commit -m "feat(calls): resolve real group call participants in one batch"
```

### Task 3: Render real attendees in the call event card

**Files:**
- Modify: `src/features/messages/components/MessageList.tsx`
- Modify: `src/features/messages/components/MessageBubble.tsx`
- Modify: `src/features/calls/components/CallEventCard.tsx`
- Test: `tests/call-events-browser.mjs`

**Interfaces:**
- Consumes: `selectCallEventParticipants` and `useCallEventParticipants`.
- Produces: `MessageBubble` accepts `callParticipants?: CallParticipant[]`; `CallEventCard` treats `participants` as real attendees only.

- [ ] **Step 1: Write the failing group-call browser test**

In `tests/call-events-browser.mjs`, give the group chat a call event with four chat members but only two real rows in `call_participants` (initiator plus one attendee), mock `read_profiles_visible`, and assert two avatars with the correct initials, no `+1`, and the real `2 participants` count. Run and confirm it fails because the current card shows chat members.

- [ ] **Step 2: Run the browser suite to verify it fails**

Run: `node tests/call-events-browser.mjs`
Expected: FAIL on avatar count/initials.

- [ ] **Step 3: Wire the real participants**

In `MessageList.tsx`, collect visible group call ids, call `useCallEventParticipants`, and pass each event's real participants to `MessageBubble`. In `MessageBubble.tsx`, remove the `chat.members` mapping and accept `callParticipants`. In `CallEventCard.tsx`, use `selectCallEventParticipants`, render up to two real avatars including the initiator, compute `+N` from the real list, and render no avatar row when the list is empty. Keep `joinedCount` for the count label.

- [ ] **Step 4: Run the browser suite to verify it passes**

Run: `node tests/call-events-browser.mjs`
Expected: PASS, including no phantom avatars or `+1`.

- [ ] **Step 5: Commit**

```bash
git add src/features/messages/components/MessageList.tsx src/features/messages/components/MessageBubble.tsx src/features/calls/components/CallEventCard.tsx tests/call-events-browser.mjs
git commit -m "fix(calls): show only real attendees on group call cards"
```

### Task 4: Final verification

- [ ] **Step 1: Run the full unit suite**

Run: `pnpm test`
Expected: 0 failures.

- [ ] **Step 2: Run typecheck and focused lint**

Run: `pnpm typecheck` and `pnpm exec biome check src/features/calls src/features/messages src/styles`
Expected: exit 0.

- [ ] **Step 3: Run the affected browser suite at all widths**

Run: `node tests/call-events-browser.mjs`
Expected: PASS at 375, 768 and 1280.

- [ ] **Step 4: Whole-branch review and commit any fixes**

Dispatch the final reviewer with the review package; fix Critical/Important findings with RED→GREEN tests; run the suite again.

## Review Focus

- A group call whose real attendee list is still loading must never show chat members as placeholders.
- A call with the initiator plus one attendee must show exactly two avatars and no `+N`.
- A call with five attendees must show two avatars and `+3`.
- Grouped consecutive messages must still use the same 12px gap as every other timeline entry.
- Date separators and unread markers must not add their old 19–20px margins on top of the shared gap.
