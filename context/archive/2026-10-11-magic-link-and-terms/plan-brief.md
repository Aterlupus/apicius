# Magic link and terms — Plan Brief

> Full plan: `context/changes/magic-link-and-terms/plan.md`

## What & Why

S-01 closes the gated entry for US-01: cooks sign in with a magic link (no password) and accept the terms of service before using protected product routes. The existing email+password scaffold must be adapted so the rest of the MVP path (feed → recipe graph) can assume authenticated, ToS-accepted users.

## Starting Point

Astro SSR app with `@supabase/ssr` cookie sessions, password sign-in/sign-up forms and API routes, middleware protecting only `/dashboard`, and a password-centric smoke test in CI. No OTP callback, no terms UI, and no `profiles` table.

## Desired End State

A user enters email, checks ToS, receives a magic link, completes `/auth/callback`, and reaches gated pages only with a `profiles` row recording `terms_version = "1"`. Password auth is gone; smoke/CI prove the flow via Admin `generateLink` plus the pending-terms cookie.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Password auth in MVP | Remove password paths | Matches PRD non-goals; one flow to maintain |
| When to accept ToS | Checkbox before sending magic link | Cheap UX; FR-002 without a second post-login page |
| Where to store acceptance | `public.profiles` | Queryable, RLS-friendly, versionable later |
| Ungated hit on gated route | Redirect to magic-link sign-in | Keeps current middleware/smoke shape; no landing in this slice |
| Auth UI shape | Single Sign in page | Magic link unifies register/login |
| ToS content | Static `/terms` placeholder | Unblocks checkbox + link without legal review |
| Smoke strategy | Admin `generateLink` after form POST | E2E without Inbucket in CI; preserves pending-terms cookie |
| Terms versioning | `terms_accepted_at` + constant `"1"`, no re-accept gate | Auditable baseline; re-prompt deferred |

## Scope

**In scope:** Magic-link OTP + PKCE callback; pending-terms cookie → `profiles` upsert; `/terms` placeholder; remove password/signup UX; middleware terms gate on existing protected routes; smoke + CI secret key; local Auth redirect URLs for Astro `:4321`.

**Out of scope:** OAuth/password; post-callback accept page; ToS re-accept on version bump; marketing landing; `?next=` return URLs; production legal copy; Inbucket-based CI; expanding gates to future feed/recipe routes.

## Architecture / Approach

```mermaid
sequenceDiagram
  participant U as User
  participant App as Astro_app
  participant SB as Supabase_Auth
  participant DB as profiles

  U->>App: POST email plus ToS checkbox
  App->>App: Set pending_terms_version cookie
  App->>SB: signInWithOtp emailRedirectTo callback
  SB-->>U: Magic link email
  U->>App: GET /auth/callback?code=
  App->>SB: exchangeCodeForSession
  App->>DB: Upsert terms_accepted_at and version
  App-->>U: Redirect home session cookie
  U->>App: GET /dashboard
  App->>DB: Require profile terms match
  App-->>U: Dashboard 200
```

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Profiles schema and terms constant | `profiles` + RLS + `TERMS_VERSION` | RLS/grant mistakes blocking upsert |
| 2. Magic-link API and callback | OTP + callback + cookie bridge | PKCE/redirect mismatch |
| 3. Auth UI and terms page | Single form, `/terms`, nav cleanup | Leftover password links |
| 4. Middleware terms gate | Gated routes need accepted profile | Locking out valid sessions if upsert fails |
| 5. Smoke, CI, Auth config | generateLink smoke + `:4321` allow-list | CI missing service-role env |

**Prerequisites:** Local Docker/Supabase; ability to run Astro preview on `:4321`. Hosted redirect allow-list needed before production email works.
**Estimated effort:** ~2–3 focused sessions across 5 phases (auth + CI are the heavy parts).

## Open Risks & Assumptions

- Hosted Supabase redirect URLs and email templates are configured outside this repo; local `config.toml` alone does not fix production.
- A session created without the pending-terms cookie will not get a `profiles` row — middleware correctly keeps gated routes closed until the user requests a new link with the checkbox.
- Smoke depends on Admin `generateLink` semantics staying stable for local Supabase CLI.

## Success Criteria (Summary)

- User can complete magic-link sign-in with ToS and open `/dashboard`.
- Password signup/signin are unavailable in UI and API.
- `npm run smoke` (and CI smoke job) pass on the new flow.
