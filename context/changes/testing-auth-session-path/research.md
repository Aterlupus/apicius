---
date: 2026-11-25T22:54:06+01:00
researcher: arczi
git_commit: 795a571dccec16812f2f92842379e89888487ddd
branch: master
repository: apicius
topic: "Ground test-plan Phase 2 risk #1 (auth session path)"
tags: [research, testing, auth, magic-link, smoke, callback]
status: complete
last_updated: 2026-11-25
last_updated_by: arczi
---

# Research: Ground test-plan Phase 2 risk #1 (auth session path)

**Date**: 2026-11-25T22:54:06+01:00
**Researcher**: arczi
**Git Commit**: 795a571dccec16812f2f92842379e89888487ddd
**Branch**: master
**Repository**: apicius

## Research Question

Ground rollout Phase 2 of `context/foundation/test-plan.md` for Risk #1: real failure path for magic-link/OTP → callback → session → gated product; verify (not blindly accept) Risk Response Guidance; locate existing tests; cheapest useful layer; flag speculative risks or misleading hot-spot evidence.

## Summary

On this inspected tree (`795a571`), Risk #1’s **happy path is already automated** in `scripts/smoke.mjs` + CI (OTP request + Admin `generateLink` + POST callback → `/feed`, no mailbox UI). Phase 2 should **extend smoke for negative paths**, not introduce Playwright solely to re-prove the same HTTP session contract.

| Risk | Guidance verdict | Cheapest layer (verified) | Main gap vs current automation |
|------|------------------|---------------------------|--------------------------------|
| #1 auth session | Happy-path proof **confirmed already**; “e2e required” **corrected** → smoke+; bad-origin half-login claim **partially speculative** | Extended integration/smoke (same harness) | No bad redirect/origin (or dead-token) step; smoke is happy-path-only on allow-list |

Hot-spot dirs `src/` and `scripts/` match likelihood for this risk. `supabase/migrations/` is weak evidence for #1 (profiles/ToS schema, not OTP/callback/allow-list). Allow-list lives in `supabase/config.toml` (+ hosted dashboard), not in app code and not in migrations.

## Detailed Findings

### Failure path: OTP → callback → cookie → gated product (#1)

Ordered path on this tree:

1. `POST /api/auth/signin` validates email+terms, builds `emailRedirectTo` from `context.url.origin` + `/auth/confirm`, calls `signInWithOtp`, and only on success sets HttpOnly `pending_terms_version` then redirects `/auth/check-email` ([src/pages/api/auth/signin.ts:50-72](src/pages/api/auth/signin.ts)).
2. Real email (not required for session proof) uses template `{{ .RedirectTo }}?token_hash=…&type=magiclink` → `GET /auth/confirm`. Missing `token_hash` renders “Link incomplete” and does not call callback ([src/pages/auth/confirm.astro:13-40](src/pages/auth/confirm.astro)).
3. Confirm form (or smoke) `POST /auth/callback` with `token_hash` → `verifyOtp({ type: "magiclink" })` ([src/pages/auth/callback.ts:75-101](src/pages/auth/callback.ts)). Session cookies are written only via Supabase SSR `setAll` in `createClient` ([src/lib/supabase.ts:9-18](src/lib/supabase.ts)).
4. `persistTermsAndRedirect`: matching pending cookie → profiles upsert → clear cookie → **`/feed`**; no pending + no accepted profile → **`signOut` + `?error=terms_required`**; already-accepted profile → `/feed` ([src/pages/auth/callback.ts:15-46](src/pages/auth/callback.ts)).
5. Middleware then allows `/feed` only with user + accepted terms ([src/middleware.ts](src/middleware.ts) — Phase 1 research; not re-quoted here).

Dead/missing token surfaces on this path: empty `token_hash` → sign-in error redirect; `verifyOtp` error → sign-in with `error.message`; no `user.id` → “Sign-in failed” ([src/pages/auth/callback.ts:80-98](src/pages/auth/callback.ts)). None of those three branches redirect to `/feed`.

Legacy GET `/auth/callback` (`exchangeCodeForSession`) remains for PKCE/error query params ([src/pages/auth/callback.ts:49-71](src/pages/auth/callback.ts)); shipped primary path is POST `token_hash`.

### Bad redirect / origin and “half-login”

- **Allow-list is Supabase-config, not app-enforced.** Exact URLs are `site_url` + `additional_redirect_urls` in local config ([supabase/config.toml:152-164](supabase/config.toml)). App only constructs `emailRedirectTo` / smoke `redirectTo` from request/`BASE_URL` origin ([signin.ts:51](src/pages/api/auth/signin.ts), [scripts/smoke.mjs:93-98](scripts/smoke.mjs)). README documents hosted Site URL + Additional Redirect URLs; no app-side allow-list helper exists under `src/`.
- **OTP failure before session:** on `signInWithOtp` error (platform may reject bad `emailRedirectTo`), signin redirects with `?error=` and does **not** set `pending_terms_version` ([signin.ts:60-72](src/pages/api/auth/signin.ts)). That is explicit failure without an auth session cookie from this handler.
- **Anti-limbo after verify without terms:** callback `signOut`s when pending cookie is missing/mismatched and profile lacks accepted terms ([callback.ts:36-46](src/pages/auth/callback.ts)). Guidance “not half-login” is **supported for this inspected branch**.
- **Half-login-adjacent (different failure):** after successful `verifyOtp`/`exchangeCodeForSession`, a profiles upsert error redirects to sign-in **without** `signOut` ([callback.ts:28-29](src/pages/auth/callback.ts)) — cookies may already be set via `setAll`. Middleware signed−ToS (`terms_required` without sign-out) is intentional product gate (covered by Phase 1 smoke), not a bad-origin case.
- **“Bad origin → not half-login” as a single testable app invariant:** partially **speculative**. There is no in-repo app check of origins; behavior depends on GoTrue rejecting non-allow-listed `redirectTo`/`emailRedirectTo`. No smoke step probes a non-listed URL. Exact Admin `generateLink` vs `signInWithOtp` failure timing for a bad `redirectTo` was **not** live-probed in this research pass.

### Existing tests vs Risk #1 guidance

| Guidance cell | Status on this tree |
|---------------|---------------------|
| After OTP (+ CI without mailbox UI), callback sets session and lands on gated product | **Covered** — `requestMagicLink` asserts `pending_terms_version` → `/auth/check-email`; `completeMagicLinkViaAdmin` POSTs callback → `/feed`; signed `/feed` 200 + catalog body ([scripts/smoke.mjs:148-167](scripts/smoke.mjs)). CI: keep mailpit for OTP *request*, do not read mailbox; Admin `generateLink` ([.github/workflows/ci.yml:42-43](/.github/workflows/ci.yml), [60](/.github/workflows/ci.yml)). |
| Challenge “Inbucket = auth works” | **Met by design** — smoke/CI never open mailbox UI; session via callback + `generateLink`. Manual Inbucket remains README-only. |
| Bad redirect/origin → explicit failure, not half-login | **Gap** — smoke always uses good `Origin: BASE_URL` and allow-listed `redirectTo` ([smoke.mjs:66](scripts/smoke.mjs), [97](scripts/smoke.mjs)). |
| Avoid e2e on mailbox UI | **OK** — no Playwright / e2e dirs; no `@playwright/test` in package scripts inspected. |
| Avoid happy-path-only without bad origin | **Gap** — current #1 automation is happy-path-only on origin/redirect. |
| Dead/invalid token (“martwy link”) | **Gap** — callback error branches exist in code; smoke does not POST a bad/empty `token_hash`. |

No unit tests cover auth/callback (only derive unit suite from Phase 1).

### Cheapest useful layer

**Extend `scripts/smoke.mjs`**, not introduce Playwright for Phase 2 Risk #1.

Evidence: smoke already implements the CI-without-mailbox contract (real OTP request + Admin token + cookie jar + manual redirects + gated `/feed` asserts) and is required in CI. Confirm-page “Continue” UX is bypassed by direct `POST /auth/callback` with `hashed_token` — browser not required to prove session. Bad allow-list / dead-token cases can be asserted at the same HTTP layer (error `Location`, then gated `/feed` still 302 / no product body). Playwright remains justified later for Risk #2 graph UI, not for closing #1 if HTTP shows “error redirect + no usable gated session”.

Test-plan §3/§4 “e2e (lub smoke+)” / “Playwright none yet — see Phase 2–3” should be read as: **Phase 2 closes #1 with smoke+; Playwright is optional for this risk and not required by grounded failure surfaces.**

### Hot-spot evidence quality

- `src/` — real anchors (signin API, callback, confirm, supabase SSR cookies).
- `scripts/` — real harness (`smoke.mjs`); likelihood evidence that matched.
- `supabase/migrations/` — **misleading as #1 failure anchor**. Migrations define `profiles` / recipe RLS (ToS and catalog), not OTP redirect allow-list or callback session write. Allow-list evidence is `supabase/config.toml` (and hosted Auth settings outside the repo).

## Code References

- `src/pages/api/auth/signin.ts:50-72` — OTP request, `emailRedirectTo`, pending-terms cookie
- `src/pages/auth/callback.ts:15-46,75-101` — terms persist, anti-limbo signOut, POST `verifyOtp`
- `src/pages/auth/confirm.astro:13-40` — confirm UI / incomplete link
- `src/lib/supabase.ts:9-18` — SSR `setAll` session cookies
- `supabase/config.toml:152-164` — local redirect allow-list
- `scripts/smoke.mjs:79-122,148-167` — OTP + generateLink + gated feed asserts
- `.github/workflows/ci.yml:42-43,60` — mailpit kept; mailbox unread; smoke against preview

## Architecture Insights

- Session proof ≠ mail delivery. Mailbox only supplies `token_hash` for humans; Admin `generateLink` supplies the same hash for automation.
- App redirect target after success is hardcoded `/feed`; platform allow-list must include `/auth/confirm` and `/auth/callback` (and site origin). Misconfigured allow-list presents as auth failure at OTP/send or click time, not as a separate Astro gate.
- Two completion paths (POST magiclink vs GET PKCE) share `persistTermsAndRedirect`; smoke exercises POST only.

## Historical Context (from prior changes)

- Magic-link archive chose smoke without Inbucket in CI; Admin `generateLink` + pending-terms cookie ordering — **supported** by current `scripts/smoke.mjs` ([context/archive/2026-10-11-magic-link-and-terms/plan.md](context/archive/2026-10-11-magic-link-and-terms/plan.md)).
- Impl-review F4 anti-limbo (`signOut` + `terms_required`) — **supported** by [callback.ts:36-46](src/pages/auth/callback.ts).
- Confirm + `verifyOtp(token_hash)` anti-prefetch path — **supported**; smoke bypasses confirm UI by POSTing hash.
- Post-callback landing `/feed` (recipe-feed archive) — **supported**.
- Risk #1 “bad origin” negative automation — **not** closed in magic-link archive (they fixed allow-list for happy path only) — **partial** vs current guidance.
- Phase 1 research treated smoke as the integration harness with `generateLink` — **supported**; Phase 1 did not add bad-origin steps (out of that phase’s risks).

## Related Research

- `context/archive/2026-11-25-testing-critical-path-foundation/research.md` — gate/feed/smoke foundation; auth happy path assumed, not negative allow-list.
- Magic-link slice has no archive `research.md`; decisions live in plan + impl-review.

## Open Questions

- How to assert “bad redirect/origin” cheaply in smoke: (a) `signInWithOtp` / `generateLink` with a non-allow-listed `redirectTo` and expect Admin/API or app error, and/or (b) after a failed attempt, assert `/feed` still 302 for the jar — exact GoTrue error text needs a one-shot probe during plan/implement.
- Whether dead/empty `token_hash` POST should be in Phase 2 scope alongside bad origin (code already has explicit failure; guidance names origin more than dead link).
- Whether “sets session” needs an explicit auth-cookie name assert in the jar, or `/feed` 200 after callback remains the oracle (current smoke uses the latter plus `pending_terms_version` on request).

## Guidance corrections for test-plan (carry-forward)

1. **#1 Likely cheapest layer:** correct “e2e (lub rozszerzony smoke HTTP)” → **extended smoke HTTP**; Playwright not required to close Risk #1 on this tree.
2. **#1 What would prove protection:** happy path is **already proven** in smoke/CI; Phase 2 proof bar should emphasize the **negative** case (bad redirect/origin and/or dead token → error Location + no gated product session), not re-litigate OTP→`/feed`.
3. **#1 Context to ground:** “allow-list origin” is **Supabase `config.toml` / hosted Auth**, not an app module under `src/`.
4. **#1 Must challenge “Inbucket = auth”:** stands; already operationalized — keep that challenge, do not add mailbox e2e.
5. **Hot-spot `supabase/migrations/`:** misleading likelihood cite for #1; prefer `scripts/` + auth pages + `supabase/config.toml` as signal dirs if Source is refreshed.
6. **Speculative edge:** treating “bad origin always causes half-login” as an observed app bug is unsupported; observed anti-limbo is terms-related `signOut`. Test should prove **no usable gated session after bad redirect attempt**, not invent an app allow-list.
