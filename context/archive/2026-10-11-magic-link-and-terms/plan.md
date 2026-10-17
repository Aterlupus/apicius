# Magic link and terms Implementation Plan

## Overview

Replace email+password auth with Supabase magic-link (OTP) sign-in and require terms-of-service acceptance (checkbox before sending the link, persisted on `profiles` after callback) before gated product routes. Adapt the existing Astro SSR + `@supabase/ssr` scaffold; rewrite smoke/CI to prove the new path without a real mailbox.

## Current State Analysis

- Auth is password-based: `POST /api/auth/signin` → `signInWithPassword`, `POST /api/auth/signup` → `signUp`, React forms with password fields, `/auth/confirm-email` messaging page. Sessions use cookie SSR in `src/lib/supabase.ts`; middleware gates only `/dashboard` and redirects anonymous users to `/auth/signin`.
- No OTP request, no PKCE callback route, no terms UI or persistence. No `profiles` (or app `users`) table — only `auth.users` plus recipe-graph tables with `authenticated` SELECT RLS.
- `scripts/smoke.mjs` and the CI `smoke` job assume password signup/signin. CI writes only `API_URL` + `ANON_KEY` into `.env`; no service-role key. Local `supabase/config.toml` has `site_url` / `additional_redirect_urls` on `:3000` while Astro/smoke use `:4321`.
- PRD FR-001 / FR-002 and roadmap S-01 lock magic link + ToS before gated flows; email+password and OAuth are non-goals for MVP.

## Desired End State

After this plan:

1. A visitor signs in with email only: accepts ToS checkbox, receives a magic link, lands on `/auth/callback`, gets a cookie session, and has a `profiles` row with `terms_accepted_at` + `terms_version = "1"`.
2. Password signup/signin UI and API routes are gone; Topbar exposes a single Sign in entry; `/terms` serves a static placeholder; a check-email page replaces confirm-email messaging.
3. Middleware allows gated routes only when the user is authenticated **and** has accepted the current terms version; otherwise redirects to `/auth/signin` (same pattern as today for anonymous users).
4. Smoke (local + CI) proves: anonymous dashboard redirect → request magic link with terms → Admin `generateLink` + callback with pending-terms cookie → dashboard 200 → sign-out → dashboard redirect. CI supplies a service-role/secret key only to the smoke process.
5. Local Auth redirect allow-list includes the Astro origin used by smoke (`http://127.0.0.1:4321` / `http://localhost:4321` as needed for `emailRedirectTo` + callback).

### Key Discoveries:

- Cookie SSR client to extend: `src/lib/supabase.ts` (`createServerClient` + `getAll`/`setAll`).
- Gate pattern: `src/middleware.ts:4-21` — `PROTECTED_ROUTES` + redirect `/auth/signin`; extend with a terms check, not a second public landing.
- `signInWithOtp` supports PKCE + `options.emailRedirectTo` and optional `options.data`; session is established via `exchangeCodeForSession(code)` on a server callback route (Supabase SSR pattern).
- Checkbox-before-OTP does not create a DB row until the link is used: bridge with a short-lived HttpOnly cookie (e.g. `pending_terms_version`) set on successful OTP request and consumed on callback to upsert `profiles`.
- Smoke decision: Admin `generateLink` (service role) after the form POST so the pending-terms cookie is already in the jar; CI must export the local secret/service key (today only anon is written in `.github/workflows/ci.yml`).
- AGENTS.md asks for zod on API routes; `zod` is not currently a dependency — add it when validating the OTP request body.
- Migration/RLS convention: `supabase/migrations/YYYYMMDDHHmmss_*.sql` with granular per-operation policies (see recipe-graph migration).

## What We're NOT Doing

- Email+password or OAuth (PRD non-goals); no dual auth behind a feature flag.
- Post-callback “Accept terms” page or re-accept gate when `terms_version` changes (store version `"1"` only; no mismatch middleware flow in this slice).
- Public marketing landing as the gated-route response (keep immediate redirect to sign-in).
- Return-URL / `?next=` open-redirect hardening beyond the existing “always `/auth/signin`” behavior.
- Final legal copy for ToS (placeholder page is enough).
- Reading Inbucket UI in CI; captcha on OTP; custom email HTML templates in-repo.
- Expanding `PROTECTED_ROUTES` to future feed/recipe pages (those slices add their own gates); this change keeps `/dashboard` and the terms invariant for whatever is already gated.
- Changing recipe-graph schema or RLS.

## Implementation Approach

Keep form POST + redirect UX. Replace password APIs with a single magic-link request endpoint that requires terms acceptance, sets a pending-terms cookie, and calls `signInWithOtp` with `emailRedirectTo` pointing at `/auth/callback`. The callback exchanges the PKCE `code`, upserts `public.profiles` for `auth.uid()`, clears the cookie, and redirects home. Middleware loads the session as today and additionally requires an accepted profile for protected prefixes. Smoke uses the real request path for the cookie + Admin `generateLink` to obtain an actionable URL without mail. Align `supabase/config.toml` redirect allow-list with the Astro smoke origin.

## Critical Implementation Details

- **Pending-terms cookie lifecycle:** Set only after server-side validation that terms were accepted and OTP send succeeded (or at least was attempted without a client error that would confuse the user). Cookie value must equal the app constant `TERMS_VERSION` (`"1"`). On callback, upsert `profiles` only when the cookie is present and matches; then clear it. If callback runs without the cookie, establish the session but do not invent acceptance — middleware will keep gated routes closed until a later successful accept path (user must request a new link with the checkbox).
- **Redirect allow-list:** Magic-link `emailRedirectTo` and Admin `generateLink` `redirectTo` must be exact origins listed in Auth config; update local `site_url` / `additional_redirect_urls` for `:4321` or smoke/callback will fail with redirect errors that look like auth bugs.
- **Smoke ordering:** (1) `POST` magic-link request with terms → (2) Admin `generateLink` for the same email with `redirectTo` = app callback → (3) follow/exchange into `/auth/callback` using the same cookie jar → (4) assert dashboard + profile side effects. Skipping step 1 leaves no pending-terms cookie and fails the terms gate by design.

---

## Phase 1: Profiles schema and terms constant

### Overview

Add `public.profiles` with terms acceptance columns and RLS so an authenticated user can read/upsert only their own row. Export a shared `TERMS_VERSION` constant for cookie, upsert, and middleware checks.

### Changes Required:

#### 1. Migration for `profiles`

**File**: `supabase/migrations/YYYYMMDDHHmmss_profiles_terms.sql` (timestamp at implement time)

**Intent**: Persist ToS acceptance per auth user so gated access can be enforced server-side and audited later.

**Contract**: Table `public.profiles` with `user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`, `terms_accepted_at timestamptz NOT NULL`, `terms_version text NOT NULL`, `created_at` / `updated_at` timestamptz defaults. Enable RLS. Policies: `SELECT` / `INSERT` / `UPDATE` for `authenticated` where `user_id = auth.uid()` (no delete for MVP). `GRANT` appropriate privileges to `authenticated` for PostgREST. No public/anon access.

#### 2. Shared terms version constant

**File**: `src/lib/terms.ts` (new)

**Intent**: Single source for the MVP terms version string used by API, callback, middleware, and UI link labeling if needed.

**Contract**: Export `TERMS_VERSION = "1"` (string). No DB round-trip.

### Success Criteria:

#### Automated Verification:

- `npx supabase db reset` (or project-equivalent migrate) applies the new migration without error
- `npm run lint` passes for new `src/lib/terms.ts`

#### Manual Verification:

- In local Studio/SQL, `profiles` exists with RLS enabled; anon cannot select rows

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Magic-link API and callback

### Overview

Replace password auth APIs with OTP request + PKCE callback that writes `profiles` when the pending-terms cookie is present. Remove signup password API.

### Changes Required:

#### 1. Magic-link request endpoint

**File**: `src/pages/api/auth/signin.ts` (replace behavior); remove or stop using `src/pages/api/auth/signup.ts`

**Intent**: Accept email + terms acceptance, send magic link, and remember pending terms for the callback.

**Contract**: `POST` only. Validate input (add `zod` dependency if not present). Reject when terms not accepted. Call `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: <origin>/auth/callback, shouldCreateUser: true } })`. On success: set HttpOnly, `SameSite=Lax`, short-max-age cookie `pending_terms_version=<TERMS_VERSION>`; redirect to check-email page. On error: redirect to `/auth/signin?error=...`. Delete signup API route file (or make it redirect to sign-in) so password signup cannot be POSTed.

#### 2. Auth callback route

**File**: `src/pages/auth/callback.ts` (or `.astro` GET handler — prefer a server route that can set cookies), matching Astro SSR conventions in this repo

**Intent**: Complete PKCE exchange and persist terms acceptance when the user arrived via a consented request.

**Contract**: `GET` with `code` query param → `exchangeCodeForSession(code)`. If `pending_terms_version` cookie equals `TERMS_VERSION` and user is present, upsert `profiles` (`user_id`, `terms_accepted_at=now()`, `terms_version`). Clear pending cookie. Redirect `/` on success; on failure redirect `/auth/signin?error=...`. Ignore forged absolute `next` params (out of scope); fixed success redirect `/` is fine.

#### 3. Sign-out unchanged behavior

**File**: `src/pages/api/auth/signout.ts`

**Intent**: Keep clearing the session; no terms-specific logic required.

**Contract**: Still `POST` → `signOut` → redirect `/`.

#### 4. Env / client notes for Admin (smoke only)

**File**: `.env.example`, optionally a tiny `src/lib/supabase-admin.ts` **only if** smoke imports from the app; prefer constructing the admin client inside `scripts/smoke.mjs` with env vars so the Workers bundle never ships the secret

**Intent**: Document `SUPABASE_SECRET_KEY` / service-role usage for smoke without exposing it to the Cloudflare app runtime schema unless required.

**Contract**: App `astro.config.mjs` `env.schema` stays on publishable/anon `SUPABASE_KEY` for request path. Smoke reads secret from process env. `.env.example` documents the smoke-only secret clearly.

### Success Criteria:

#### Automated Verification:

- `npm run lint` and `npx astro check` pass
- Requesting magic link without terms acceptance does not set a session and does not create acceptance (covered fully in Phase 5 smoke; here at least typecheck/lint clean)

#### Manual Verification:

- With local Supabase + Inbucket: submit email + checkbox → email arrives → link hits callback → row appears in `profiles` with `terms_version = '1'`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Auth UI and terms page

### Overview

Single Sign in surface (email + ToS checkbox + link to `/terms`), check-email waiting page, remove password/signup UI, update Topbar.

### Changes Required:

#### 1. Sign-in form and page

**File**: `src/components/auth/SignInForm.tsx`, `src/pages/auth/signin.astro`

**Intent**: Collect email and mandatory ToS acceptance; POST to magic-link endpoint.

**Contract**: Fields: email; checkbox (required) with link to `/terms`; submit “Send magic link”. Client validation: email format + checkbox checked. Remove password fields and signup cross-link. Reuse `FormField` / `SubmitButton` / `ServerError` patterns.

#### 2. Check-email page; remove obsolete auth pages

**File**: `src/pages/auth/check-email.astro` (new); remove or redirect `src/pages/auth/signup.astro`, `src/pages/auth/confirm-email.astro`; delete unused `SignUpForm.tsx` / `PasswordToggle.tsx` if unreferenced

**Intent**: Clear post-request waiting state; eliminate password signup UX.

**Contract**: After successful OTP request, user lands on check-email copy. Visiting `/auth/signup` redirects to `/auth/signin` (301/302) if a stub is kept for old links.

#### 3. Terms placeholder

**File**: `src/pages/terms.astro` (new)

**Intent**: Provide a real URL for the checkbox link without final legal review.

**Contract**: Static page with title, short draft placeholder body, and visible version/date note aligned with `TERMS_VERSION` (`"1"`). Public (not gated).

#### 4. Topbar

**File**: `src/components/Topbar.astro`

**Intent**: Stop advertising Sign up; one entry to magic-link sign-in.

**Contract**: Anonymous: single “Sign in” link to `/auth/signin`. Authenticated: unchanged dashboard/sign-out.

### Success Criteria:

#### Automated Verification:

- `npm run lint` and `npx astro check` pass
- No remaining imports of deleted password-only components

#### Manual Verification:

- Desktop + mobile: sign-in shows email + checkbox + terms link; unchecked submit blocked; `/terms` readable; Topbar has no Sign up

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Middleware terms gate

### Overview

Extend request middleware so gated routes require both a Supabase user and an accepted `profiles` terms row for `TERMS_VERSION`.

### Changes Required:

#### 1. Terms-aware protection

**File**: `src/middleware.ts`; optionally `src/lib/terms.ts` helper `hasAcceptedTerms(profile)`

**Intent**: Enforce FR-002 at the edge of gated product flows, not only at the form.

**Contract**: For `PROTECTED_ROUTES` (still at least `/dashboard`): if no user → redirect `/auth/signin`. If user but no profile row or `terms_version !== TERMS_VERSION` → redirect `/auth/signin` (optionally with a stable error query). Do not add a separate accept page. Avoid blocking `/auth/*` and `/terms` and `/api/auth/*`.

#### 2. Locals typing (if useful)

**File**: `src/env.d.ts`

**Intent**: Optional typed `locals` for profile/terms if middleware attaches it for pages.

**Contract**: Either attach `termsAccepted: boolean` on locals or keep the check internal to middleware; do not break existing `locals.user`.

### Success Criteria:

#### Automated Verification:

- `npm run lint` and `npx astro check` pass

#### Manual Verification:

- Session without `profiles` acceptance cannot open `/dashboard` (force-delete row or skip cookie in a controlled test); after proper magic-link+terms flow, `/dashboard` works

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Smoke, CI, and Auth redirect config

### Overview

Rewrite smoke for magic link + terms; give CI a service-role key for `generateLink`; fix local Auth redirect URLs for Astro `:4321`. Update README auth docs.

### Changes Required:

#### 1. Smoke script

**File**: `scripts/smoke.mjs`

**Intent**: Prove adapter + Auth + terms gate without a human mailbox.

**Contract**: Steps roughly: home 200; anonymous `/dashboard` → `/auth/signin`; `POST /api/auth/signin` with email + terms → check-email; Admin `generateLink` (`type: 'magiclink'`) using secret key + `redirectTo` callback; complete callback with same cookie jar; `/dashboard` 200; sign-out; `/dashboard` → sign-in again. Fail clearly if secret env missing. Remove password assertions.

#### 2. CI smoke job

**File**: `.github/workflows/ci.yml`

**Intent**: Supply local secret/service key to smoke while build/preview still use anon/publishable key.

**Contract**: From `supabase status -o env`, also capture service/secret key into the environment used by `npm run smoke` (not necessarily into `.dev.vars` for the preview process if avoidable). Keep build secrets as today.

#### 3. Local Auth config

**File**: `supabase/config.toml`

**Intent**: Allow magic-link redirects to the Astro smoke/dev origin.

**Contract**: `site_url` and `additional_redirect_urls` include `http://127.0.0.1:4321` and/or `http://localhost:4321` (and callback paths as required by exact-match rules). Document hosted dashboard redirect allow-list in README for production.

#### 4. README

**File**: `README.md` (auth sections)

**Intent**: Document magic-link + terms flow, local Inbucket, smoke secret env, and redirect URL setup.

**Contract**: Remove password-flow instructions that would mislead implementers.

### Success Criteria:

#### Automated Verification:

- `BASE_URL=http://localhost:4321 npm run smoke` passes against local Supabase + preview (or CI-equivalent)
- CI `smoke` job configuration includes secret key extraction (verified by dry-read of workflow + local run)

#### Manual Verification:

- Fresh browser: request link → Inbucket → click → lands signed-in with `profiles` row; dashboard accessible; sign-out works

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Addendum (impl-review)

- Terms / `profiles` writes by `authenticated` are an intentional **soft MVP gate**; middleware enforcement is UX/compliance for draft ToS, not hard authz against Data API self-upsert. Server-only write hardening is deferred. (impl-review F1, Fix A)
- Happy path uses in-repo `supabase/templates/magic_link.html` + `/auth/confirm` + POST `verifyOtp(token_hash)` so email preview/prefetch cannot consume the one-time `/auth/v1/verify` URL. This supersedes the Phase 2 PKCE-only `emailRedirectTo → /auth/callback` sketch and the “no custom email HTML in-repo” non-goal for local Auth. PKCE GET on `/auth/callback` remains as a fallback. (impl-review F2/F3)

## Testing Strategy

### Unit Tests:

- None required for this slice beyond existing `test:unit` (derivation) staying green. Pure helpers (e.g. terms cookie parse) may use `node:test` only if extracted and non-trivial.

### Integration Tests:

- `scripts/smoke.mjs` is the integration harness: OTP request → generateLink → callback → gated dashboard → sign-out.

### Manual Testing Steps:

1. Unchecked ToS: submit blocked or rejected; no email sent / no acceptance.
2. Checked ToS: receive magic link; after click, `profiles` has `terms_version = '1'`.
3. Open `/dashboard` while signed out → `/auth/signin`.
4. Expire or reuse a magic link → no new session (Supabase behavior); user remains able to request a new link.
5. `/terms` loads without auth.

## Performance Considerations

Auth remains one `getUser()` per request plus one lightweight `profiles` read on gated routes only. No feed/list changes. OTP email latency is external (Supabase/Inbucket) and out of app budget.

## Migration Notes

- New `profiles` table is additive; no backfill required (no production password users to migrate in this greenfield MVP). Existing local password users may need a fresh magic-link sign-in + terms checkbox to gain a profile row.
- After deploy, configure the hosted Supabase Auth redirect allow-list to include the production callback URL before enabling real email delivery.

## References

- PRD: `context/foundation/prd.md` (FR-001, FR-002, US-01, Open Question #1 resolved as redirect-to-sign-in for this slice)
- Roadmap S-01: `context/foundation/roadmap.md`
- Auth scaffold: `src/middleware.ts`, `src/lib/supabase.ts`, `src/pages/api/auth/*`, `src/components/auth/*`
- Smoke/CI: `scripts/smoke.mjs`, `.github/workflows/ci.yml`
- Prior parallel foundation: `context/archive/2026-10-05-recipe-graph-seed/`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Profiles schema and terms constant

#### Automated

- [x] 1.1 `npx supabase db reset` (or project-equivalent migrate) applies the new migration without error — e3a5b3a
- [x] 1.2 `npm run lint` passes for new `src/lib/terms.ts` — e3a5b3a

#### Manual

- [x] 1.3 In local Studio/SQL, `profiles` exists with RLS enabled; anon cannot select rows — e3a5b3a

### Phase 2: Magic-link API and callback

#### Automated

- [x] 2.1 `npm run lint` and `npx astro check` pass — 2f59712
- [x] 2.2 Requesting magic link without terms acceptance does not set a session and does not create acceptance (covered fully in Phase 5 smoke; here at least typecheck/lint clean) — 2f59712

#### Manual

- [x] 2.3 With local Supabase + Inbucket: submit email + checkbox → email arrives → link hits callback → row appears in `profiles` with `terms_version = '1'` — 2f59712

### Phase 3: Auth UI and terms page

#### Automated

- [x] 3.1 `npm run lint` and `npx astro check` pass — a4565f6
- [x] 3.2 No remaining imports of deleted password-only components — a4565f6

#### Manual

- [x] 3.3 Desktop + mobile: sign-in shows email + checkbox + terms link; unchecked submit blocked; `/terms` readable; Topbar has no Sign up — a4565f6

### Phase 4: Middleware terms gate

#### Automated

- [x] 4.1 `npm run lint` and `npx astro check` pass — d1bdbd7

#### Manual

- [x] 4.2 Session without `profiles` acceptance cannot open `/dashboard` (force-delete row or skip cookie in a controlled test); after proper magic-link+terms flow, `/dashboard` works — d1bdbd7

### Phase 5: Smoke, CI, and Auth redirect config

#### Automated

- [x] 5.1 `BASE_URL=http://localhost:4321 npm run smoke` passes against local Supabase + preview (or CI-equivalent) — ec57c4a
- [x] 5.2 CI `smoke` job configuration includes secret key extraction (verified by dry-read of workflow + local run) — ec57c4a

#### Manual

- [x] 5.3 Fresh browser: request link → Inbucket → click → lands signed-in with `profiles` row; dashboard accessible; sign-out works — ec57c4a
