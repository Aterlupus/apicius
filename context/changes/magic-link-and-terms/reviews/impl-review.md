<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Magic link and terms

- **Plan**: context/changes/magic-link-and-terms/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-10-15
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical 4 warnings 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Findings

### F1 — Terms acceptance is a soft gate (client-writable profiles)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261012231056_profiles_terms.sql:14
- **Detail**: `authenticated` may INSERT/UPDATE own `profiles` row via PostgREST. A session JWT can set `terms_version = "1"` without the checkbox/cookie path, so middleware ToS check is UX/compliance, not hard authz. Matches plan RLS shape; recipe-graph neighbors are SELECT-only. Combined with forgeable `pending_terms_version` cookie (HttpOnly, but client-settable), acceptance is not strongly attested.
- **Fix A ⭐ Recommended**: Document as intentional soft gate for MVP draft ToS (README / plan addendum); defer hard attestation
  - Strength: Honest about threat model; no schema rewrite for MVP.
  - Tradeoff: Does not harden enforcement.
  - Confidence: HIGH — PRD/MVP ToS is placeholder; plan stored version `"1"` only.
  - Blind spot: Future legal/compliance needs may require stronger binding.
- **Fix B**: Persist acceptance only via controlled server path (revoke client writes; SECURITY DEFINER RPC or service-role upsert)
  - Strength: Makes middleware check meaningful against Data API forgery.
  - Tradeoff: New migration + callback/path changes; smoke impact.
  - Confidence: MEDIUM — right long-term, heavier than slice budget.
  - Blind spot: Exact RPC/RLS design not prototyped here.
- **Decision**: Fixed via Fix A — documented soft MVP gate in README + plan addendum

### F2 — In-repo magic-link email template contradicts “What We're NOT Doing”

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: supabase/templates/magic_link.html
- **Detail**: Plan non-goals listed “custom email HTML templates in-repo”. Implementation added `[auth.email.template.magic_link]` + template so links land on `/auth/confirm?token_hash=…` (anti-prefetch). Required for the intentional confirm-flow adaptation; still an unplanned EXTRA vs written non-goals.
- **Fix A ⭐ Recommended**: Add plan addendum documenting confirm + custom local template as intentional adaptation
  - Strength: Aligns plan with shipped reality for archive/status.
  - Tradeoff: Plan becomes slightly moving target.
  - Confidence: HIGH — adaptation was driven by real Inbucket/prefetch failures during implement.
  - Blind spot: Hosted Supabase still needs dashboard template/redirect config (README already notes redirects).
- **Fix B**: Remove in-repo template and rely on default `/auth/v1/verify` only
  - Strength: Restores literal non-goal compliance.
  - Tradeoff: Reintroduces one-time-link consumption via email preview; worse local UX.
  - Confidence: HIGH that regressions return locally.
  - Blind spot: None significant.
- **Decision**: Fixed via Fix A — plan addendum documents confirm + in-repo magic_link template as intentional adaptation

### F3 — Happy path drifted from PKCE-only callback to confirm + verifyOtp

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/pages/auth/confirm.astro, src/pages/auth/callback.ts, src/pages/api/auth/signin.ts
- **Detail**: Plan Phase 2 specified `emailRedirectTo` → `/auth/callback` + GET `exchangeCodeForSession(code)`. Shipped path uses `/auth/confirm` + POST `verifyOtp({ token_hash })`; PKCE GET path retained as legacy. Smoke adapted accordingly. Intent (magic link + pending-terms → profiles) is met; coordinates differ.
- **Fix**: Document the confirm/verifyOtp happy path in a plan addendum (and keep PKCE GET as fallback).
- **Decision**: Fixed via same plan addendum as F2 (confirm + verifyOtp + PKCE fallback)

### F4 — Session can exist without terms (limbo UX)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/auth/callback.ts
- **Detail**: Successful OTP/session without matching `pending_terms_version` still redirects `/` and leaves the user signed in; middleware blocks `/dashboard` with `terms_required`. Topbar shows authenticated state. Plan allowed “establish session but do not invent acceptance”; UX can confuse.
- **Fix**: On missing/mismatched pending cookie after verify, redirect to `/auth/signin?error=terms_required` (optionally sign out) instead of `/`.
- **Decision**: FIXED — no pending cookie: if profile already accepted → `/`; else signOut + `/auth/signin?error=terms_required`

### F5 — `signout` API route missing `prerender = false`

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/pages/api/auth/signout.ts
- **Detail**: Neighbors (`signin.ts`, `callback.ts`, `signup.ts`) export `prerender = false` per AGENTS.md. With `output: "server"` this is usually redundant, but the contract is inconsistent.
- **Fix**: Add `export const prerender = false;` to `signout.ts`.
- **Decision**: FIXED — added `export const prerender = false;`

### F6 — Welcome hero still advertises Sign up

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/components/Welcome.astro:36
- **Detail**: Phase 3 required Topbar to drop Sign up; `Welcome.astro` still links to `/auth/signup` (302 stub → sign-in). Harmless but leftover password-era CTA copy. Primary “Sign In” CTA already exists beside it.
- **Fix**: Remove the secondary “Sign Up” CTA (keep “Sign In” → `/auth/signin`).
- **Decision**: FIXED — removed Sign Up CTA; Sign In remains

## Success criteria (automated)

- `npm run lint` — PASS
- `npx astro check` — PASS (0 errors)
- `BASE_URL=http://localhost:4321 npm run smoke` — PASS (7/7)
- CI workflow extracts `SERVICE_ROLE_KEY`/`SECRET_KEY` → `SUPABASE_SECRET_KEY` — PASS (dry-read)
- No imports of deleted password components — PASS
- Progress Manual items 1.3–5.3 — all `[x]` (human-confirmed during implement)
