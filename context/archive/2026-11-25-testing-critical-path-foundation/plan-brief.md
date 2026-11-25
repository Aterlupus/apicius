# Critical-path test foundation — Plan Brief

> Full plan: `context/changes/testing-critical-path-foundation/plan.md`
> Research: `context/changes/testing-critical-path-foundation/research.md`

## What & Why

Protect the critical path against gate failures (#3), empty/wrong inventories (#4), ungated product HTML (#5), and a “signed feed that is empty/error but 200” false green (#6). Phase 1 of the test plan needs cheapest real signal: smoke HTTP + `node:test`, not Vitest/Playwright yet.

## Starting Point

Smoke already covers anon 302 and signed status 200 after magic-link+terms; `request()` has no body; signed−ToS is untested. Derive has four `node:test` cases (including empty `[]`) but no seed-shaped oracle; CI does not run `test:unit`.

## Desired End State

Smoke proves anon redirect, signed feed catalog in the body, and `terms_required` after ToS strip. Unit proves seed inventory DTO fidelity; CI runs units. Test-plan §6 documents the patterns; §2/#4 guidance matches research.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| -------- | ------ | ---------------- | ------ |
| Layers for #3/#5/#6 | Extend `scripts/smoke.mjs` | Real cookies + middleware + preview; research confirmed cheapest | Research |
| Layer for #4 | Keep `node:test`; no Vitest | Existing runner closes risk; Vitest optional DX only | Research / Plan |
| #4 depth | Seed-oracle (`scrambled-eggs`) + CI `test:unit` | Proves catalog fidelity; §5 requires unit after Phase 1 | Plan |
| #5 proof | Status 302 + Location only | Middleware short-circuit; body assert optional/costly | Plan |
| Signed−ToS jar | Happy-path then Admin profile delete/stale | Callback signs out without pending terms; same jar | Research |
| #6 proof | Feed body ≥1 `/recipes/` link; not empty/error headings | Status-200-only is the named anti-pattern | Research / Plan |
| Phase order | Smoke → unit/CI → cookbook | Cost × signal; docs last | Plan |
| Final docs | §6 cookbook + §2/#3/#6 + §4 Vitest note | Carry-forward corrections from research | Research / Plan |

## Scope

**In scope:** Smoke body + signed−ToS step; seed-oracle unit; CI unit wire; test-plan §6 + guidance sync.

**Out of scope:** Vitest, Playwright, e2e for 302, inventory HTML smoke, middleware unit-only, product feature changes, implementation-mirror oracles.

## Architecture / Approach

```mermaid
flowchart LR
  anon[Anon GET /feed] --> mw[Middleware]
  mw -->|302 signin| r5[Risk 5]
  signed[Signed+ToS jar] --> feed[GET /feed body]
  feed -->|catalog href| r6[Risk 6]
  signed --> strip[Admin strip profile]
  strip --> tos[GET /feed terms_required]
  tos --> r3[Risk 3]
  seed[Seed-shaped fixtures] --> unit[node:test derive]
  unit --> r4[Risk 4]
```

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Smoke harness — body + signed−ToS | #6 catalog body + #3 terms_required; keep #5 | Wrong step order / jar contamination |
| 2. Derive seed-oracle + CI unit | Seed DTO oracle + CI `test:unit` | Oracle drifts from seed.sql |
| 3. Cookbook + guidance sync | §6 patterns; §2/#4 corrections | Writing file anchors into §2 Source |

**Prerequisites:** Local/CI preview + Supabase Admin env as today’s smoke; research.md complete.
**Estimated effort:** ~1–2 sessions across 3 phases.

## Open Risks & Assumptions

- `generateLink` / Admin lookup reliably yields `user_id` for profile strip in CI Supabase.
- Service-role DELETE/UPDATE on `profiles` works in the smoke job’s local stack.
- Hand-transcribed seed literals stay in sync until a later seed-change discipline exists.

## Success Criteria (Summary)

- Smoke fails if feed is empty/error-at-200 or signed−ToS still reaches product HTML.
- Unit fails if seed-shaped derive inventories diverge from the hand oracle; CI runs units.
- Contributors can add unit/smoke checks from §6 without re-reading research.
