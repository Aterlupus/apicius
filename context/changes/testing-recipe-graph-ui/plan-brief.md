# Recipe graph UI smoke+ — Plan Brief

> Full plan: `context/changes/testing-recipe-graph-ui/plan.md`
> Research: `context/changes/testing-recipe-graph-ui/research.md`

## What & Why

Protect Phase 3 risks: detail must show a readable graph with parallel joins (#2), and inventories on detail must match the graph DTO in SSR (#4). Status-only smoke and derive unit alone leave those failure modes open.

## Starting Point

Signed smoke already reads feed bodies; detail is still `200` on `scrambled-eggs` only. Graph markers and inventories are SSR HTML. Derive unit covers inventory math; Playwright is not installed.

## Desired End State

Smoke fails if `weeknight-pasta` loses stages, join edges, or join markers, or if inventory HTML drifts from a hand seed oracle. Test-plan §6/§2 tell contributors to use smoke+ for these risks — not Playwright-by-default.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| -------- | ------ | ---------------- | ------ |
| Test layer for #2 | Smoke+ body markers only | Join/stage/edge markers are SSR-visible; e2e would over-escalate | Research + Plan |
| Inventory wire proof | Same `weeknight-pasta` body | One signed GET closes #2 and #4 SSR gap without a second slug | Plan |
| §2/#2 cheapest layer | Correct to smoke+ this phase | Research flagged e2e cell as misleading | Research + Plan |
| Parallel-join seed | `weeknight-pasta` | Real stage→stage join; scrambled-eggs is excluded by `findParallelJoins` | Research |
| Playwright | Out of scope | No client UX in this risk wording | Research + Plan |

## Scope

**In scope:**
- Extend `scripts/smoke.mjs` signed detail to `weeknight-pasta` + `readBody` markers (#2 + #4)
- Update `context/foundation/test-plan.md` §6 cookbook and §2/#2 (and related §3/§4/§5) guidance

**Out of scope:**
- Playwright / amount-toggle e2e
- New derive unit cases / derive-in-smoke oracles
- Product UI feature work
- Phase 4 quality-gates redesign

## Architecture / Approach

Reuse the existing magic-link smoke jar. After feed catalog asserts, `GET /recipes/weeknight-pasta` with body includes for stage labels, join edge labels, `data-parallel-join` / `data-join-cue`, and hand-transcribed inventory strings from `supabase/seed.sql`. Document the pattern; do not introduce a browser runner.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Smoke graph + inventory wire proof | Failing smoke on list-only graph or wrong inventories | Brittle markers or wrong seed |
| 2. Cookbook + guidance sync | §6 + §2 smoke+ wording | Leaving “Phase 3 = e2e” in the plan |

**Prerequisites:** Phase 1–2 smoke + unit already green in CI; seed loaded in the smoke environment  
**Estimated effort:** ~1–2 sessions across 2 phases

## Open Risks & Assumptions

- Preview/CI environments load `supabase/seed.sql` including `weeknight-pasta`
- Marker attribute names (`data-parallel-join`, `data-join-cue`) stay stable in SSR markup

## Success Criteria (Summary)

- Smoke proves parallel-join graph + inventory wire on `weeknight-pasta`
- Test plan no longer requires Playwright to close Phase 3 #2/#4 as worded
- No Playwright dependency added
