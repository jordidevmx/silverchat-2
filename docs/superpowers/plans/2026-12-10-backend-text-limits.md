# Backend Text Limits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce every user-sent text limit in PostgreSQL so a direct Supabase client cannot bypass the UI or the RPCs.

**Architecture:** `BEFORE INSERT OR UPDATE OF <columns>` triggers validate only the fields being written, so legacy rows stay operable for unrelated updates. A single rollback-safe SQL suite proves every limit on Staging. The existing global `messages.content <= 10000` CHECK stays as the coarse backstop.

**Tech Stack:** PostgreSQL/PLpgSQL, Supabase CLI, `pnpm test:db`.

**Spec:** `docs/superpowers/specs/2026-11-27-message-length-limit-design.md` (the 10,000 ceiling and its intent). This plan extends that design to the narrower product limits.

## Global Constraints

- No UI changes: the existing composer, story reply, profile, and settings limits stay as they are.
- Every new database rule must hold for direct `authenticated` writes, not only RPC calls.
- Text is bounded with `char_length` (Unicode code points); the browser counts UTF-16 code units, so the UI is never more permissive.
- Verification uses Staging (`gffdrrtatxdiucigtwdn`) with `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` before any write.
- Migration and tests are English; no new dependencies.

## Review Focus

- A signup whose `raw_user_meta_data.display_name` exceeds 50 characters must not fail `handle_new_user()`.
- A legacy row that already exceeds a new limit must still allow unrelated updates (pin, avatar, username).
- A story reply must be rejected above 500 even when the message type is `text`.
- Media captions must be rejected above 500 for `image`, `video`, and `audio`; file captions above 200.
- Profile and reaction direct writes must be rejected, and table-owner (definer/service) writes to chat, community, and channel metadata must still respect the limits even though authenticated direct writes are already revoked.

---

### Task 1: Add the failing rollback-safe suite

**Files:**
- Create: `supabase/tests/text_limits.sql`

- [ ] Write the suite with fixtures for a group chat, community, channel, story, direct chat, and message reaction.
- [ ] Assert every over-limit direct write is rejected and every exact-limit write is accepted.
- [ ] Run `pnpm test:db --staging supabase/tests/text_limits.sql` and confirm it fails with "Statement unexpectedly succeeded" before the migration exists.

### Task 2: Add the backend triggers

**Files:**
- Create: `supabase/migrations/20261210120000_backend_text_limits.sql`

- [ ] Add `enforce_message_text_limits()` and its trigger for `content`, `type`, and `reply_to_story_id`.
- [ ] Add `enforce_profile_text_limits()` and its trigger for names, bio, and `social_links`.
- [ ] Add `enforce_chat_text_limits()`, `enforce_community_text_limits()`, and `enforce_channel_text_limits()` with their triggers.
- [ ] Add `enforce_reaction_text_limits()` and its insert trigger.
- [ ] Update `handle_new_user()` to clamp metadata `display_name` to 50 characters.
- [ ] Apply the migration to Staging and run the suite until it passes.

### Task 3: Verify and deliver

**Files:**
- No additional files.

- [ ] Run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
- [ ] Re-run every touched suite plus `text_limits.sql` on Staging.
- [ ] Commit the plan, migration, and suite together.
