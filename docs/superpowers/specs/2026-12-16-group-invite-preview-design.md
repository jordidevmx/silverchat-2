# Group invite preview design

## Intent

When someone scans or opens a group invite link before joining, the invitation
screen should identify the group clearly: centered group avatar, the group name,
a short description, and the invite explanation before the join action.

## Goals

- Show the group avatar, name, description, and existing invite helper text in
  that order, with actions preserved.
- Keep the current centered card on the authenticated `/chats/join/:token`
  route instead of introducing a separate overlay dialog.
- Clamp long descriptions visually to 3 lines below 1024 CSS px and 2 lines from
  1024 px, with "Show more" / "Show less" only when needed.
- Omit the description block when the group has no description.
- Use the existing group icon fallback when the group has no avatar.
- Load only the minimal preview metadata through an invite token.
- Show loading, invalid/revoked, and transient error states without offering to
  join on an invalid link.

## Non-goals

- Changing the join RPC, approval flow, or invite administration UI.
- Exposing member lists, messages, or storage paths before joining.
- Making the route a real modal dialog.
- New dependencies.

## Approaches considered

1. **Token preview RPC + token-authorized avatar signing (chosen).** A
   `SECURITY DEFINER` RPC returns only name, description, and whether an avatar
   exists. The existing signing edge function gains a group-invite avatar kind
   backed by a second token-authorized RPC. It keeps Storage membership policies
   intact and reuses the current signing pattern.
2. **Open the avatars Storage policy whenever a group has an active invite.**
   Simpler, but any authenticated user with the chat id and path could read the
   avatar without possessing the invite token.
3. **Return avatar bytes or a path from the preview RPC.** Bytes are expensive
   and uncacheable; a path still cannot be signed under the current Storage
   policy without option 2.

## UX decisions

- Card content order: avatar, "Group invitation" eyebrow, group name heading,
  description (optional), divider, invite helper text, status/error, actions.
- Avatar is centered at 96 px; names wrap without horizontal overflow.
- Description clamping uses CSS line clamp, never a character cutoff, so copy,
  widths, and languages render naturally. The complete text stays in the DOM.
  The toggle uses `aria-expanded` and `aria-controls`.
- On narrow screens the two actions stack; from `sm` upward they sit on one row.
- Invalid or revoked links show the existing invalid-link message and only
  "Back to chats". Preview transport failures show a generic load failure and
  "Try again", not an invalid-link accusation.

## Architecture

- `supabase/migrations/20261216120000_group_invite_preview.sql` adds
  `get_group_invite_preview(text)` and
  `authorize_group_invite_avatar_read(text)`, both authenticated + MFA,
  `SECURITY DEFINER`, fixed `search_path`, least-privilege grants.
- `supabase/functions/sign-channel-media/index.ts` accepts
  `kind: "group_invite_avatar"` with the invite token, authorizes through the
  caller-scoped RPC, then signs with the existing admin client.
- `src/features/group-invite/lib/groupInvite.ts` is the provider boundary for
  preview fetch, avatar signing, join RPC, and pure payload parsers.
- `src/features/group-invite/components/GroupInvitePage.tsx` owns queries and
  states; the route re-exports it. `src/components/ui/avatar.tsx` gains an
  optional fallback node so the invite card can reuse the avatar primitive with
  the group icon.
- i18n copy lives in `src/i18n/locales/es.ts`; `pnpm i18n:extract` refreshes
  `source-keys.json`.

## Verification

- Rollback-safe SQL suite on Staging for metadata shape, invalid/revoked tokens,
  no-avatar case, MFA and role checks, and avatar authorization.
- Node unit tests for preview/join parsers and token validation.
- Chromium browser test with mocked boundaries at 375, 768, and 1280 px:
  clamped line counts, expand/collapse, full text in DOM, short/empty
  descriptions, avatar and fallback, invalid/retry states, join navigation,
  light/dark and accent themes, no horizontal overflow.
- `pnpm test`, `pnpm typecheck`, focused Biome check, `pnpm i18n:extract`, and
  Vite build.
