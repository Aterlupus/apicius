# Auth session path tests — Plan Brief

> Full plan: `context/changes/testing-auth-session-path/plan.md`
> Research: `context/changes/testing-auth-session-path/research.md`

## What & Why

Protect Risk #1: after magic-link/OTP, the user must get a real session on gated product — or an explicit failure, not half-login. Phase 2 closes the gap research found: happy path is already in smoke; negatives (dead token) and corrected allow-list guidance are not.

## Starting Point

`scripts/smoke.mjs` + CI already prove OTP request + Admin `generateLink` + callback → `/feed` without reading the mailbox. Smoke is happy-path-only on tokens/origin. GoTrue silently falls back to `site_url` on bad `redirectTo` (no API error). No Playwright yet.

## Desired End State

Smoke fails if empty/garbage callback tokens still reach gated `/feed`. Existing no-mailbox happy path remains. Test-plan §6.3 and §2/#1 tell contributors to extend smoke (not mailbox e2e) and not assert a false “bad origin API error” contract.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| -------- | ------ | ---------------- | ------ |
| Layer for #1 | Extended smoke, not Playwright | Same HTTP session contract already in CI; browser not required | Research / Plan |
| Negative proof | Dead/empty + garbage `token_hash` on POST callback | Stable app/GoTrue error Locations; proves no gated session | Research + probe / Plan |
| Bad redirectTo | Do not assert API failure | Platform silent fallback to `site_url` | Probe / Plan |
| Session oracle | Keep `/feed` status/Location/body | Matches existing smoke; no cookie-name assert | Research / Plan |
| Happy path | Keep as regression; clarify comments only | Already covers OTP→session without mailbox | Research / Plan |
| Docs | §6.3 cookbook + §2/#1 guidance sync | Carry-forward corrections | Research / Plan |

## Scope

**In scope:** Dead-token smoke steps; happy-path regression hygiene; test-plan §6.3 + §2/#1 corrections.

**Out of scope:** Playwright, Inbucket e2e, bad-`redirectTo` API-error assert, CSRF Origin 403 as #1 proof, product/auth feature changes, auth-cookie-name oracle.

## Architecture / Approach

```mermaid
flowchart TD
  anon[Anon gate steps] --> dead[POST callback empty/garbage token]
  dead -->|302 error Location| feedDeny[GET /feed still 302]
  feedDeny --> otp[POST OTP request pending cookie]
  otp --> admin[Admin generateLink hashed_token]
  admin --> ok[POST callback success]
  ok --> feedOk[GET /feed 200 catalog]
```

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Smoke dead-token negatives | Empty/garbage callback → error + no gated session | Wrong step order / jar contamination |
| 2. Happy-path regression guard | OTP→Admin→`/feed` still proven without mailbox | Accidentally removing happy-path steps |
| 3. Cookbook + guidance sync | §6.3 patterns; §2/#1 corrections | Writing file anchors into §2 Source |

**Prerequisites:** Local/CI preview + Supabase Admin env as today’s smoke; `research.md` complete.
**Estimated effort:** ~1 session across 3 phases (Phase 2 is thin).

## Open Risks & Assumptions

- Garbage-token GoTrue message may drift; Location prefix `/auth/signin?error=` remains the durable assert.
- Hosted Auth matches local silent `redirectTo` fallback (documented; not re-probed on cloud in research).

## Success Criteria (Summary)

- Smoke fails if a dead callback token still yields gated `/feed`.
- No-mailbox happy path still PASSes in the same run.
- Contributors can add auth-session smoke+ checks from §6 without inventing Playwright or mailbox UI tests.
