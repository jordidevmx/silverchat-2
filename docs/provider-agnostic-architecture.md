# Provider-Agnostic Architecture & Migration Blueprint

**Status:** Architectural Blueprint & Future Handoff  
**Date:** 2026-11-28  
**Scope:** Backend, Database, Realtime, Storage, Hosting/PaaS, and Frontend Decoupling

---

## 1. Purpose & Architectural Goals

### Why This Exists

SilverChat was initially built for speed using **Supabase** (Postgres, PostgREST, GoTrue Auth, Realtime, Storage, Edge Functions) and **Netlify** (SPA hosting + serverless BFF auth functions). While this accelerated initial development, it introduced deep vendor lock-in:

1. **Reliability & Control:** Managed BaaS/PaaS outages, dashboard instability, or free-tier limits directly impact availability and developer velocity.
2. **Portability:** Moving to a container/Git-based PaaS (such as **Primcloud**, Railway, Fly.io, Render, or a standalone VPS) is currently non-trivial because application logic, authorization, and client queries are tightly coupled to Supabase and Netlify primitives.
3. **Future-Proofing Across Providers & AI Agents:** Any future change—switching backend hosts, databases, object storage, DNS/registrars, frontend hosts, or AI coding agents—should be a **localized adapter change**, not a multi-week rewrite across 100+ UI files.

### Explicit Non-Goals

- **No premature microservices:** Do not split SilverChat into dozens of independent network services. A single modular backend service (HTTP + WebSockets + background worker) is sufficient and far easier to operate.
- **Keep PostgreSQL as the relational core:** PostgreSQL is already an open standard. The goal is to decouple from **Supabase-specific schemas/APIs** (`auth.*`, `storage.*`, PostgREST, `supabase-js`), not to abandon SQL/Postgres.
- **No big-bang rewrite:** Every migration step must preserve behavior and pass existing verification suites before moving to the next phase.

---

## 2. Current Coupling Baseline

*Baseline audited on `main` at commit `21a2caa` (`2026-11-28`).*

| Layer | Current Implementation | Coupling Footprint | Migration Complexity |
| :--- | :--- | :--- | :--- |
| **Frontend Data Access** | Direct `@supabase/supabase-js` usage via `src/lib/supabase.ts` | **105 files** in `src/` referencing `supabase` (`157` `.from()` calls, `113` `.rpc()` calls) | **High** (requires adapter boundary) |
| **Frontend Realtime** | Supabase Realtime `postgres_changes` | **6** `.channel()` subscriptions (e.g., `useRealtimeMessages.ts`, `useChats.ts`, `useActiveCall.ts`, `useIncomingCall.ts`, `useChannelMessages.ts`, `security-banners.tsx`) | **Medium–High** |
| **Frontend Storage** | Supabase Storage buckets (`avatars`, `chat_media`, `story_media`, `channel_media`) | **6** `.storage.` integration points + SQL RLS on `storage.objects` | **Medium** |
| **Database & Business Logic** | Managed Supabase Postgres (`38` migrations) | **145** RLS policies, **239** SQL functions, **36** triggers, **648** `auth.*` references, `pg_cron` | **High** |
| **Auth & BFF** | Netlify Functions + Supabase GoTrue | **7** functions in `netlify/functions/` (`auth-signin`, `auth-callback`, `auth-refresh`, `auth-logout`, `auth-backup-code-verify`, `auth-turnstile-verify`, `cleanup-deleted-accounts`) | **Low–Medium** |
| **Serverless Edge** | Supabase Deno Edge Functions | **3** functions in `supabase/functions/` (`livekit-token`, `send-push`, `sign-channel-media`) | **Low** |
| **External Integrations** | LiveKit, Cloudflare Turnstile, Web Push | Already behind standard HTTP/SDKs or env-based configuration | **Low** |

### Important Note on PaaS Targets (e.g., Primcloud)

Container/Git PaaS platforms like **Primcloud** follow a **"Bring Your Own Stack"** model: they run your application processes (Node.js/TypeScript, workers, WebSockets, custom `Dockerfile` or Buildpacks) with managed TLS/custom domains, **but they do not ship a drop-in Supabase BaaS replacement** (no built-in PostgREST, GoTrue, or SQL-triggered Realtime). Migrating off Supabase therefore means owning a standard application server + standard Postgres + S3-compatible object storage + WebSocket/PubSub layer.

---

## 3. Target Agnostic Architecture

To make SilverChat genuinely portable across backends, PaaS providers, registrars, and AI agents, enforce **four clean boundaries**:

```mermaid
flowchart LR
  UI["React UI & Hooks"] --> Ports["Domain Ports (src/ports)"]
  Ports --> AdapterA["SupabaseAdapter (Transition)"]
  Ports --> AdapterB["HttpWsAdapter (Target)"]
  AdapterB --> API["Portable Node/TS Server + Dockerfile"]
  API --> PG["Standard PostgreSQL"]
  API --> Redis["Valkey / Redis PubSub"]
  API --> S3["S3-Compatible Storage (R2 / S3)"]
```

### Boundary 1 — Frontend Ports & Adapters (`src/ports/` & `src/adapters/`)

- **Rule:** UI components, TanStack Query hooks, and Zustand stores **must never** import `@supabase/supabase-js` or any vendor-specific SDK directly.
- All data, auth, realtime, storage, and call operations go through typed domain interfaces (ports), such as:
  - `AuthPort` (session, magic link/OTP, MFA/backup codes, logout)
  - `ChatsPort` & `MessagesPort` (queries, mutations, pagination, outbox sync)
  - `RealtimePort` (chat/call/channel event subscriptions)
  - `MediaPort` (upload, signed URL resolution, deletion)
  - `CallsPort` (LiveKit token minting, call signaling)
- **Why:** Swapping backends becomes a **single adapter swap** (`SupabaseAdapter` -> `HttpWsAdapter`) verified against the same port contract.

### Boundary 2 — Portable Containerized Backend (No Vendor Serverless APIs)

- Consolidate `netlify/functions/*` (`@netlify/functions`) and `supabase/functions/*` (`Deno.serve`, `esm.sh`) into a single standard **Node.js + TypeScript** service (e.g., Fastify or Hono) packaged with a standard `Dockerfile` and `package.json` scripts.
- **Why:** A standard HTTP + WebSocket container runs identically on **Primcloud**, Railway, Fly.io, Render, or any Linux VPS with Docker. Zero reliance on Netlify redirects or Deno-only Edge runtimes.

### Boundary 3 — Standard Infrastructure Primitives

| Capability | Current (Coupled) | Target (Portable Standard) |
| :--- | :--- | :--- |
| **Database** | Supabase Postgres (`auth.users`, `auth.uid()`, `pg_cron`) | Standard PostgreSQL (`users` table in `public`/`app` schema; scheduled jobs in a Node worker; authorization enforced in API layer or via transaction-local session vars) |
| **Realtime** | Supabase Realtime (`postgres_changes`) | Standard WebSockets on the Node server + Redis/Valkey PubSub for multi-instance fan-out |
| **Object Storage** | Supabase Storage + `storage.objects` RLS | Any S3-compatible store (Cloudflare R2, AWS S3, Backblaze B2, MinIO) using backend-minted presigned URLs |
| **Auth & MFA** | Supabase GoTrue + `auth.mfa_*` | App-owned auth service (signed HTTP-only cookies + short-lived JWTs + TOTP/backup codes) |

### Boundary 4 — Registrar, DNS & Frontend Hosting Independence

- Keep **domain registration** separate from **DNS management** (e.g., neutral DNS provider) and **compute hosting**.
- Serve the Vite static bundle (`dist/`) either from any static CDN or directly behind the same reverse proxy/PaaS as the backend, routing `/api/*` and `/ws` cleanly without Netlify-specific `netlify.toml` rewrite rules.

---

## 4. Phased Migration Playbook (For Future Execution)

> **Golden Rule for AI Agents:** Never migrate two layers in the same phase. Keep the app working and passing tests at the end of every phase.

### Phase 1 — Frontend Adapter Extraction (Zero Behavior Change)

- **Goal:** Eliminate direct `supabase` imports across the 105 files in `src/`.
- **Actions:**
  1. Define domain port interfaces under `src/ports/` and shared DTOs.
  2. Implement `SupabaseAdapter` wrapping existing `src/lib/supabase.ts` calls.
  3. Refactor features incrementally (`auth`, `chats`, `messages`, `calls`, `novedades`, `chat-settings`, `settings`, `communities`) to depend only on ports.
- **Exit Criteria:** Zero imports of `@/lib/supabase` or `@supabase/supabase-js` outside `src/adapters/supabase/`. `pnpm typecheck`, `pnpm test`, and browser suites pass unchanged.

### Phase 2 — Unified Portable Backend (BFF + Edge Consolidation)

- **Goal:** Remove Netlify Functions and Supabase Edge Functions vendor lock-in.
- **Actions:**
  1. Create a standard Node/TypeScript backend service (e.g., `server/` or `apps/api/`) with a `Dockerfile` and healthcheck endpoint (`/healthz`).
  2. Port the 7 `netlify/functions/*` auth handlers and 3 `supabase/functions/*` handlers (`livekit-token`, `send-push`, `sign-channel-media`) into this service.
  3. Deployable to Primcloud (or any PaaS) while still connecting to the existing Postgres/Supabase backend during transition.
- **Exit Criteria:** Frontend works end-to-end against the new Node server locally and on Staging without `netlify dev` or `supabase/functions`.

### Phase 3 — Realtime, Storage & Auth Extraction

- **Goal:** Replace Supabase-proprietary runtime services one by one behind the Phase 1 ports.
- **Actions:**
  1. **Storage:** Move bucket uploads/downloads to an S3-compatible provider via backend presigned URLs (`MediaPort` -> HTTP/S3 adapter).
  2. **Realtime:** Replace the 6 `.channel()` `postgres_changes` subscriptions with WebSocket events emitted by the backend (`RealtimePort` -> WS adapter).
  3. **Auth:** Move login, magic links/OTP, session refresh, MFA, and backup codes from GoTrue to app-owned tables and backend routes (`AuthPort` -> HTTP adapter).
  4. **Jobs:** Move `pg_cron` tasks (e.g., account cleanup, expired story/call housekeeping) into the backend worker process.
- **Exit Criteria:** No runtime dependency on Supabase GoTrue, Supabase Realtime, or Supabase Storage.

### Phase 4 — API Data Layer & Standard Postgres Cutover

- **Goal:** Replace direct PostgREST `.from()`/`.rpc()` calls and decouple SQL migrations from `auth.*` / `storage.*`.
- **Actions:**
  1. Implement backend REST/RPC endpoints for each domain port (`ChatsPort`, `MessagesPort`, `CommunitiesPort`, etc.), enforcing authorization and MFA checks in backend middleware/queries.
  2. Refactor SQL schema/migrations so user identity references an app-owned `users` table rather than `auth.users`.
  3. Provision standard PostgreSQL on the target host/provider, migrate data, switch `HttpWsAdapter` on in production, and decommission Supabase/Netlify.
- **Exit Criteria:** Full application runs on portable Node/TS + standard Postgres + S3-compatible storage on Primcloud (or any chosen PaaS/VPS).

---

## 5. Agent Handoff & Verification Protocol

When a future AI agent resumes this work:

1. **Read this document first** alongside `AGENTS.md` and `graphify-out/` (if present).
2. **Work one phase (or one feature slice of a phase) at a time** in a dedicated git worktree/branch.
3. **Preserve contract parity:** Before replacing any Supabase query, RPC, or RLS policy, verify its exact authorization rules (blocks, group/channel roles, MFA assurance, privacy settings) against existing tests in `tests/*.test.ts` and `supabase/tests/*.sql`.
4. **Required verification gates per change:**
   - `pnpm typecheck`
   - `pnpm lint` (Biome formatting/linting)
   - `pnpm test` (unit/integration suites)
   - `tests/*-browser.mjs` (end-to-end browser verification for affected flows)
   - `pnpm test:db --staging <suite.sql>` (while Postgres/RLS changes remain active)
