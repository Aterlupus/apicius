# Auth session path tests — Implementation Plan

## Overview

Close test-plan Phase 2 Risk #1 (magic-link session without mailbox UI) by extending `scripts/smoke.mjs` with dead-token callback negatives that prove explicit failure and no gated product session, keeping the existing OTP → Admin `generateLink` → `/feed` path as regression, then documenting smoke+ patterns and corrected allow-list guidance in `context/foundation/test-plan.md`.

## Current State Analysis

- Happy path for Risk #1 is already automated: `requestMagicLink` (pending-terms cookie → `/auth/check-email`) → `completeMagicLinkViaAdmin` (POST `/auth/callback` with `hashed_token`) → `/feed` 200 + catalog body (`scripts/smoke.mjs`). CI keeps mailpit for OTP *request* only; smoke never reads the mailbox (`.github/workflows/ci.yml`).
- Session cookies are set only via Supabase SSR `setAll` during `verifyOtp` / `exchangeCodeForSession` (`src/lib/supabase.ts`, `src/pages/auth/callback.ts`). Success lands on `/feed` after terms upsert.
- Dead/missing `token_hash` on POST callback redirects to `/auth/signin?error=…` and does not open gated product (`callback.ts:80-98`).
- Redirect allow-list is Supabase-config (`supabase/config.toml` `site_url` + `additional_redirect_urls`), not app-enforced. Live probe: bad `redirectTo` / `emailRedirectTo` does **not** error — GoTrue silently falls back to `site_url`. Asserting “bad origin → API failure” in smoke would be a false contract.
- No Playwright / e2e harness exists; research corrected cheapest layer to extended smoke.

## Desired End State

- Smoke proves: empty (and garbage) `token_hash` → 302 to sign-in with error + same jar still denied on `/feed`; then existing OTP + Admin callback still reaches gated `/feed` without mailbox UI.
- Test-plan §6 documents Phase 2 auth-session smoke patterns; §2/#1 guidance names extended smoke (not e2e), dead-token/session-door negatives, and platform silent redirect fallback (not “API error on bad origin”).
- No Playwright introduced for Risk #1.

### Key Discoveries:

- Empty `token_hash` error string is app-owned and stable (`callback.ts:80-83`).
- Garbage `token_hash` yields GoTrue message encoded in Location (probed: “Email link is invalid or has expired”); prefer Location prefix `/auth/signin?error=` to reduce message coupling.
- Bad allow-listed `redirectTo` on `generateLink` / OTP succeeds with silent `site_url` fallback — do not treat as explicit failure in smoke.
- Dead-token POST on the shared jar before happy path leaves no auth cookies; later OTP + `generateLink` still works (no second jar required).

## What We're NOT Doing

- Introducing Playwright or any e2e / mailbox / Inbucket UI automation.
- Asserting that Admin `generateLink` or `signInWithOtp` returns an API error for a non-allow-listed `redirectTo` / `emailRedirectTo` (platform silent fallback).
- CSRF/bad `Origin` 403 as a substitute for Risk #1 allow-list proof (adapter concern, different threat).
- Asserting auth cookie names in the jar as the session oracle (keep `/feed` status/Location/body as today).
- Product changes to signin, callback, middleware, or Supabase config except as required to make tests runnable (tests + docs only).
- Re-implementing Phase 1 gate/feed/ToS smoke steps (already shipped).

## Implementation Approach

Order by cost × signal: add the missing negative session-door asserts first, confirm happy-path regression still holds in the same harness, then sync the test-plan cookbook and Risk #1 guidance so future contributors do not invent Playwright or a false “bad origin API error” contract.

Each test sub-phase states: behavior asserted, regression caught, research source, edge/error/boundary, anti-pattern avoided.

## Critical Implementation Details

- **Step ordering:** Insert dead-token callback steps **after** anon gate steps and **before** `magic-link request…` / `completeMagicLinkViaAdmin` on the **same** `jar`. Running them after a successful session without clearing cookies would contaminate the jar.
- **Do not** add a smoke step that expects `generateLink`/`signInWithOtp` to fail on bad `redirectTo` — local GoTrue falls back to `site_url` with `error: null`. Document that fact in the test plan instead.
- **Empty vs garbage:** Empty/missing `token_hash` may use the exact app error string (or its URL-encoded Location prefix). Garbage token should assert Location **starts with** `/auth/signin?error=` (optional tighter prefix if implementer probes once); then assert `GET /feed` → 302 `/auth/signin` for “no half-login.”

## Phase 1: Smoke dead-token negatives

### Overview

Extend smoke so the session door (`POST /auth/callback`) rejects empty and garbage tokens with explicit sign-in errors and leaves the jar without a usable gated product session.

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #1 | `POST /auth/callback` with empty/missing `token_hash` → 302; Location starts with encoded “Missing sign-in token…” error; same jar `GET /feed` → 302 `/auth/signin` | Dead link treated as success / half-login into product | `research.md` failure path; `callback.ts:80-83`; probe | Boundary: no `token_hash` field or empty string | Happy-path-only; mailbox e2e |
| #1 | `POST /auth/callback` with garbage `token_hash` → 302; Location starts with `/auth/signin?error=`; same jar `GET /feed` → 302 `/auth/signin` | Invalid/expired token opens gated product | `research.md` dead token gap; `callback.ts:91-93`; probe | Edge: GoTrue message text may drift — use prefix, not full mirror of GoTrue internals | Asserting bad `redirectTo` API error; inventing app allow-list |

### Changes Required:

#### 1. Dead-token smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Prove Risk #1 negative paths at the real session door without mailbox UI or Playwright: missing/invalid magic-link token fails explicitly and does not yield a gated product session.

**Contract**: Add step(s) that `POST /auth/callback` with form body missing/empty `token_hash`, then with a garbage `token_hash` (and `type: magiclink` if mirroring the happy form). Expect status `302` and Location prefix as above. Immediately after each (or after both, if jar still has no auth cookies), `GET /feed` must be `302` with Location starting `/auth/signin`. Place these steps after existing anon redirects and **before** the magic-link request / `completeMagicLinkViaAdmin` steps. Reuse existing `request()` + `{ status, location }` + `startsWith` matching. Do not open Inbucket/Mailpit. Do not add a second cookie jar unless sequencing after a successful session forces it (preferred sequencing avoids that).

### Success Criteria:

#### Automated Verification:

- `BASE_URL=… npm run smoke` passes including new empty-token and garbage-token steps (error Location + `/feed` still 302) and all existing steps
- No Playwright / `@playwright/test` / e2e directory introduced

#### Manual Verification:

- Skim smoke console: new dead-token steps show PASS with expected 302 Locations; later happy-path steps still PASS

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before proceeding to the next phase.

---

## Phase 2: Happy-path regression guard

### Overview

Keep the existing OTP request + Admin `generateLink` + callback → `/feed` proof as the Risk #1 happy-path regression; only adjust comments or step titles if Phase 1 sequencing made intent unclear. Do not re-litigate the path with Playwright.

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #1 | After OTP request (pending-terms cookie) + Admin `generateLink` + POST callback → 302 `/feed`; signed `/feed` 200 with catalog markers | Session path broken while dead-token negatives still pass | `research.md` Existing tests; `smoke.mjs:148-167`; CI no-mailbox | Boundary: smoke still must not read mailbox | E2E on mailbox UI; replacing smoke with Playwright for the same HTTP contract |

### Changes Required:

#### 1. Preserve and clarify happy-path smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Ensure Phase 1 negatives did not remove or weaken the CI-without-mailbox session proof; make the Risk #1 happy-path intent obvious to future editors.

**Contract**: Existing steps must remain: magic-link request → check-email + `pending_terms_version`; Admin `generateLink` + callback → `/feed`; signed feed body catalog asserts. Optionally tighten header/step comments to state that this path proves session without mailbox UI (delivery ≠ session). No new browser runner. No Inbucket scrape. No auth-cookie-name oracle required beyond current jar + `/feed` behavior.

### Success Criteria:

#### Automated Verification:

- `BASE_URL=… npm run smoke` still passes happy-path auth steps after Phase 1 negatives
- Package scripts / deps still have no Playwright e2e runner for this change

#### Manual Verification:

- Confirm smoke output still shows PASS for magic-link request, Admin callback → `/feed`, and signed feed body

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before proceeding to the next phase.

---

## Phase 3: Test-plan cookbook + guidance sync

### Overview

Document Phase 2 shipped patterns in test-plan §6, and apply research (+ probe) carry-forward corrections to §2 Risk #1 guidance and related stack/phase wording so “e2e required” and “bad origin → API failure” do not mislead the next rollout.

### Changes Required:

#### 1. Cookbook §6.3 e2e / auth-session smoke+

**File**: `context/foundation/test-plan.md`

**Intent**: Replace §6.3 TBD with how to prove auth session for Risk #1 using extended smoke (not mailbox e2e), including dead-token negatives and the no-mailbox Admin path.

**Contract**: Section `### 6.3 Adding an e2e test` (or adjacent auth-session subsection if clearer) must state: for Risk #1 prefer extending `scripts/smoke.mjs` over Playwright; OTP request + Admin `generateLink` + POST callback → gated `/feed`; add empty/garbage `token_hash` → error Location + `/feed` still 302; never automate Inbucket/Mailpit UI; do not assert GoTrue API error on bad `redirectTo` (silent `site_url` fallback). Note Playwright remains for later phases (e.g. graph UI #2) when browser UX is required. Add/update `### 6.5` dated note that Phase 2 shipped these patterns.

#### 2. Guidance + stack corrections from research

**File**: `context/foundation/test-plan.md`

**Intent**: Align §2/#1 and §3/§4 wording with grounded cheapest layer and corrected negative proof.

**Contract**: Update Risk Response Guidance for #1: cheapest layer → extended smoke HTTP (Playwright not required to close #1); “what would prove protection” emphasizes dead-token / no gated session negatives in addition to existing happy path; context notes allow-list is Supabase config (silent fallback), session door is callback. Update §3 Phase 2 Status toward completion only when this change’s Progress is done (orchestrator/implement may set Status). Refresh §8 ledger dates if §2/§4 text changes. Do **not** add file:line anchors into §2 Source column. Optionally soften hot-spot implication that `supabase/migrations/` owns #1 (signal dirs: auth pages, `scripts/`, `config.toml`) without inventing file anchors in Source.

### Success Criteria:

#### Automated Verification:

- `context/foundation/test-plan.md` §6.3 no longer reads only “TBD — see §3 Phase 2” for auth-session patterns
- §2 Risk Response Guidance for #1 names extended smoke and dead-token / no half-login proof; does not require Playwright to close #1
- §2 Source column has no new file:line anchors

#### Manual Verification:

- Read §6.3 as a new contributor: auth-session smoke+ recipe is actionable without opening research.md
- Confirm “Inbucket = auth works” remains challenged / excluded in §7 alignment

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation. Downstream continuation: `/10x-implement` next pending Progress phase; when Progress is fully `[x]`, return to `/10x-test-plan` for Phase 2 completion handoff.

---

## Testing Strategy

### Unit Tests:

- None required for Risk #1 (auth path is HTTP + platform; no new pure logic under test in this change)

### Integration Tests:

- Smoke HTTP: dead-token callback negatives; existing OTP + Admin callback happy path; gated `/feed` denial after failed token

### Manual Testing Steps:

1. Review smoke PASS lines for new dead-token steps and existing auth happy path
2. Skim §6.3 / §2/#1 for clarity and absence of file anchors in Source

## Performance Considerations

Smoke remains a single preview + local Supabase path; two extra callback POSTs + one or two `/feed` checks are negligible.

## Migration Notes

No database schema migrations. No production data. Smoke continues to use throwaway `smoke-*@example.com` users via Admin `generateLink` as today.

## References

- Related research: `context/changes/testing-auth-session-path/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risk #1, §3 Phase 2, §4–§7)
- Anchors: `scripts/smoke.mjs`, `src/pages/auth/callback.ts`, `src/pages/api/auth/signin.ts`, `src/lib/supabase.ts`, `supabase/config.toml`, `.github/workflows/ci.yml`
- Prior pattern: `context/archive/2026-11-25-testing-critical-path-foundation/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Smoke dead-token negatives

#### Automated

- [x] 1.1 BASE_URL smoke passes with empty-token and garbage-token callback steps (error Location + /feed still 302) and all existing steps — 59ae54d
- [x] 1.2 No Playwright or e2e runner dependency added — 59ae54d

#### Manual

- [x] 1.3 Smoke console shows PASS for new dead-token steps with expected 302 Locations; happy-path steps still PASS — 59ae54d

### Phase 2: Happy-path regression guard

#### Automated

- [x] 2.1 Smoke still passes OTP request + Admin callback → /feed and signed feed body after Phase 1 negatives — cc3fc12
- [x] 2.2 No Playwright e2e runner introduced for this change — cc3fc12

#### Manual

- [x] 2.3 Smoke output still shows PASS for magic-link request, Admin callback → /feed, and signed feed body — cc3fc12

### Phase 3: Test-plan cookbook + guidance sync

#### Automated

- [x] 3.1 test-plan §6.3 documents auth-session smoke+ patterns (no Phase 2 TBD-only) — a632d08
- [x] 3.2 §2 Risk #1 guidance names extended smoke and dead-token / no half-login proof without requiring Playwright — a632d08
- [x] 3.3 §2 Source column has no new file:line anchors — a632d08

#### Manual

- [x] 3.4 §6.3 cookbook is actionable for a new contributor without research.md — a632d08
- [x] 3.5 §7 / Inbucket exclusion remains aligned with delivery ≠ session — a632d08
