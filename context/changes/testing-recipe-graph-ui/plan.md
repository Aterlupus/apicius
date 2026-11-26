# Recipe graph UI smoke+ — Implementation Plan

## Overview

Close test-plan Phase 3 Risks #2 (readable detail graph / parallel joins) and #4 (inventory SSR wire proof) by extending `scripts/smoke.mjs` with signed body markers on the `weeknight-pasta` seed, then syncing cookbook and Risk Response Guidance so “e2e required for #2” and “200 = graph OK” do not mislead the next rollout.

## Current State Analysis

- Detail SSR mounts `RecipeFlowDocument` + `RecipeInventories` on `mode === "ok"` (`src/pages/recipes/[slug].astro`). Graph UI is an SSR flow-document (stages + labeled incoming edges); parallel joins set `data-parallel-join` / `data-join-cue` when ≥2 stage→stage predecessors exist (`src/lib/recipe-flow-join.ts`, `RecipeFlowDocument.astro`).
- Catalog topology and parallel-join shapes live in `supabase/seed.sql`. `weeknight-pasta` joins Cooked pasta + Tomato sauce → Plated pasta with edge labels `Drain and add pasta` / `Toss with sauce`. `scrambled-eggs` is ingredient multi-in only — excluded from `findParallelJoins`.
- Smoke already has `request(..., { readBody: true })` and `bodyIncludes` / `bodyExcludes` (used for signed feed). Signed detail is still **status 200 only** on `/recipes/scrambled-eggs` (`scripts/smoke.mjs`) — the challenged anti-pattern for #2.
- Derive inventories are unit-covered with a hand oracle (`derive-inventories.test.ts`); Phase 1 left inventory **HTML/SSR** out of scope. Detail page passes DTO fields through without re-deriving.
- Playwright / `@playwright/test` is absent. CI already runs `test:unit` and smoke against preview. Test-plan §2/#2 still lists cheapest layer as e2e; research corrected that downward to smoke+.

## Desired End State

- Signed smoke proves `/recipes/weeknight-pasta` returns 200 with body markers for stages, join-edge labels, and parallel-join attributes — a list-only / empty-graph / lost-join regression fails the step (#2).
- The same response body proves sidebar inventories match a hand-transcribed seed oracle (ingredient labels + tools + skills); empty remains explicit “None required” only where the seed warrants it (#4 SSR wire).
- Test-plan §6 documents graph/detail smoke+ patterns; §2/#2 cheapest layer is smoke+ (not Playwright); §3/§4/§5 wording no longer imply Playwright is required to close Phase 3 for these risks.
- No Playwright introduced in this change.

### Key Discoveries:

- Join markers and edge labels are SSR HTML — smoke body asserts catch Risk #2 without a browser (`research.md`; `RecipeFlowDocument.astro`).
- Current smoke detail step uses the wrong seed for parallel join and asserts status only (`smoke.mjs` scrambled-eggs 200).
- Inventory wire proof must not call `deriveInventories` to build expected strings — hand-transcribe from `supabase/seed.sql` (same oracle discipline as Phase 1 unit).
- Hot-spot dirs `scripts/` / `supabase/migrations/` are harness/schema signal, not failure homes for #2/#4 (`research.md`).

## What We're NOT Doing

- Introducing Playwright, `@playwright/test`, e2e directories, or browser amount-toggle UX tests.
- Snapshot-only asserts without node/edge/join marker strings.
- Re-testing derive math in smoke (unit already closes that slice of #4).
- Building expected inventory lists by calling `deriveInventories` / `uniqueSorted` in the test (implementation mirror).
- Using `scrambled-eggs` as the parallel-join oracle.
- Asserting HTTP status alone as proof of a readable graph.
- Product feature changes to graph/inventory UI except as required to make tests runnable (tests + docs intent).
- Phase 4 CI/quality-gates wiring beyond what already runs unit + smoke.

## Implementation Approach

Order by cost × signal: extend the existing signed smoke session with one `weeknight-pasta` body step that closes #2 and the #4 SSR gap together, then update the test-plan cookbook and guidance so future contributors copy smoke+ instead of escalating to Playwright.

Each test sub-phase states: behavior asserted, regression caught, research source, edge/error/boundary, anti-pattern avoided.

## Critical Implementation Details

- **Step placement:** Replace or upgrade the signed detail step **after** signed feed catalog asserts and **before** signed−ToS profile strip (`stripProfileThenGetFeed`). A body-read detail after ToS strip would be denied.
- **Oracle discipline:** Transcribe stage labels, join edge labels, ingredient labels, and sorted unique tools/skills from `supabase/seed.sql` for `weeknight-pasta` by hand. Do not import or invoke `deriveInventories` from smoke.
- **Marker strings:** Prefer stable HTML markers already in markup (`data-parallel-join`, `data-join-cue`, stage labels, edge label text, inventory section labels / tool strings) over brittle full-page snapshots.

## Phase 1: Smoke graph + inventory wire proof

### Overview

Extend signed smoke so one `GET /recipes/weeknight-pasta` with `readBody: true` proves a readable parallel-join graph and DTO-wired inventories, failing list-only / empty / missing-join and empty-or-wrong inventory HTML regressions.

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #2 | After signed+ToS session, `GET /recipes/weeknight-pasta` is 200; body includes stage labels `Cooked pasta`, `Tomato sauce`, `Plated pasta`; join edge labels `Drain and add pasta` and `Toss with sauce`; and parallel-join markers (`data-parallel-join` and `data-join-cue`) | Empty stages, list-only stages without join cues, lost parallel join, status-200-with-no-graph | `research.md` Risk #2; `RecipeFlowDocument.astro`; `seed.sql` weeknight-pasta; `smoke.mjs` status-only detail | Boundary: 200 + title-only / scrambled-eggs linear shape must not satisfy this step; exclude empty-stages copy if useful | “200 on detail = graph OK”; snapshot without node/edge asserts; Playwright-by-default |
| #4 | Same body includes hand-oracle inventory markers for weeknight-pasta ingredients (e.g. `Spaghetti`, `Olive oil`, `Garlic`, `Canned tomatoes`, `Salt`) and tools/skills union from seed edges (e.g. tools including `pot`, `colander`, `saucepan`, `tongs`; skills including `boil`, `simmer`, `combine`) | Inventories omitted/wrong in SSR while derive unit still green | `research.md` Risk #4 SSR gap; `RecipeInventories.astro`; `recipes.ts` derive attach; `seed.sql` | Edge: do not assert by calling derive; empty “None required” is for empty seeds — weeknight-pasta is non-empty | “UI list = derive OK” without independent oracle; implementation-mirror of derive |

### Changes Required:

#### 1. Signed weeknight-pasta detail body step

**File**: `scripts/smoke.mjs`

**Intent**: Close Risk #2 and the remaining Risk #4 SSR gap with the cheapest harness already in CI: signed HTTP + body markers on the parallel-join seed.

**Contract**: Replace the status-only step `recipe detail renders for signed-in user` (`GET /recipes/scrambled-eggs`, `{ status: 200 }`) with a step that `request("/recipes/weeknight-pasta", { readBody: true })` and expects status `200` plus `bodyIncludes` covering at least: the three stage labels above; both join edge labels; `data-parallel-join` and `data-join-cue`; ingredient labels from the seed; and representative tools/skills strings hand-copied from seed edge arrays (full sorted unions preferred if concise). Optionally `bodyExcludes` the empty-stages sentence `This recipe has no cooking stages yet.` Keep anon `/recipes/scrambled-eggs` (or equivalent) 302 gate steps unchanged. Keep step order before profile strip. Do not add Playwright. Do not call derive to build expected arrays.

### Success Criteria:

#### Automated Verification:

- `BASE_URL=… npm run smoke` passes including the new weeknight-pasta body step (graph + inventory markers) and all existing steps
- No Playwright / `@playwright/test` / e2e directory or script introduced

#### Manual Verification:

- Skim smoke console: new detail step shows PASS; confirm asserted strings match `supabase/seed.sql` weeknight-pasta by eye (not by running derive)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before proceeding to the next phase.

---

## Phase 2: Test-plan cookbook + guidance sync

### Overview

Document Phase 3 shipped smoke+ patterns in §6, correct §2/#2 cheapest layer and related stack/phase wording from research, and record that #4 thin UI wire proof ran because unit cannot catch SSR gaps.

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #2 / #4 (docs) | §6 tells contributors to extend smoke with parallel-join body markers and hand inventory oracles; §2/#2 cheapest layer is smoke+ | Future Phase 4 / contributors assume Playwright is mandatory for #2 | `research.md` guidance verdicts; interview decisions A/A/A | Boundary: do not put file:line anchors in §2 Source | Blind “Phase 3 = e2e” without SSR marker evidence |

### Changes Required:

#### 1. Cookbook §6.3 / §6.4 / §6.5 for graph detail smoke+

**File**: `context/foundation/test-plan.md`

**Intent**: Replace Phase-3-oriented “Playwright when browser UX required” wording with the shipped pattern: signed smoke body markers on a parallel-join seed for #2; thin inventory body markers for #4 SSR only; Playwright still deferred unless client-only UX is in scope.

**Contract**: Update `### 6.3` (and `### 6.4` if it still steers graph detail to e2e-by-default) so Risk #2 proof is: signed `GET /recipes/<parallel-join-slug>` with `readBody: true`; assert stages + labeled edges + join markers; challenge status-only; avoid snapshot without node/edge asserts; prefer `weeknight-pasta` (not scrambled-eggs) for parallel join. State #4 HTML wire proof uses the same body with hand seed oracle — never derive-in-test. Add dated `### 6.5` note that Phase 3 shipped these patterns without Playwright. Keep auth-session Risk #1 guidance intact.

#### 2. Guidance + stack corrections from research

**File**: `context/foundation/test-plan.md`

**Intent**: Align §2/#2 (and #4 UI clause if needed), §3 Phase 3 test-types/status notes, §4 e2e row, and §5 “e2e on critical flows” so they do not require Playwright to close Phase 3 graph risks after smoke+ ships.

**Contract**: Risk Response Guidance #2 “Likely cheapest layer” → smoke+ / extended smoke HTTP (Playwright not required when markers are SSR-visible). Keep prove/challenge/anti-pattern intent. #4 remains unit primary; note thin smoke/UI wire when unit cannot catch SSR. Update §3 Phase 3 Test types toward smoke+ (and Status when Progress completes via implement/orchestrator). Soften §4 “e2e Playwright none yet — Phase 3” and §5 gate wording so graph #2 is closed by smoke+ body markers unless a later phase adds real browser UX. Refresh §8 ledger dates if §2/§4 text changes. Do **not** add file:line anchors into §2 Source. Optionally note that `scripts/` / `migrations/` are weak failure-home signal for #2/#4 without inventing Source file anchors.

### Success Criteria:

#### Automated Verification:

- `context/foundation/test-plan.md` §6 documents weeknight-pasta / parallel-join smoke+ body markers (no Phase-3-only “must use Playwright” for #2)
- §2 Risk #2 cheapest layer names smoke+ / extended smoke, not e2e-as-required
- §2 Source column has no new file:line anchors

#### Manual Verification:

- Read §6 as a new contributor: graph detail smoke+ recipe is actionable without opening `research.md`
- Confirm “200 on detail = graph OK” remains challenged in guidance

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation. Downstream continuation: `/10x-implement` next pending Progress phase; when Progress is fully `[x]`, return to `/10x-test-plan` for Phase 3 completion handoff.

---

## Testing Strategy

### Unit Tests:

- No new unit cases required for this change (derive #4 unit already shipped). Do not add a smoke-side derive mirror.

### Integration Tests:

- Smoke HTTP: signed weeknight-pasta body markers for stages, edges, join attributes, and inventory labels; existing anon gate + auth + feed + ToS steps remain regression.

### Manual Testing Steps:

1. Review smoke PASS line for weeknight-pasta body step
2. Spot-check asserted strings against `supabase/seed.sql` weeknight-pasta
3. Skim §6 / §2/#2 for smoke+ wording and no Source file anchors

## Performance Considerations

One additional body-read GET on an already-authenticated jar is negligible versus current smoke.

## Migration Notes

No database schema migrations. Relies on existing seed data in environments that load `supabase/seed.sql`.

## References

- Related research: `context/changes/testing-recipe-graph-ui/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risks #2/#4, §3 Phase 3, §4–§6)
- Anchors: `scripts/smoke.mjs`, `src/pages/recipes/[slug].astro`, `src/components/RecipeFlowDocument.astro`, `src/components/RecipeInventories.astro`, `src/lib/recipe-flow-join.ts`, `supabase/seed.sql`
- Prior patterns: `context/archive/2026-11-25-testing-critical-path-foundation/plan.md`, `context/archive/2026-11-25-testing-auth-session-path/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Smoke graph + inventory wire proof

#### Automated

- [x] 1.1 BASE_URL smoke passes with weeknight-pasta body step (graph + inventory markers) and all existing steps — c388429
- [x] 1.2 No Playwright or e2e runner dependency added — c388429

#### Manual

- [x] 1.3 Smoke console shows PASS for weeknight-pasta body step; asserted strings match seed.sql by eye — c388429

### Phase 2: Test-plan cookbook + guidance sync

#### Automated

- [x] 2.1 test-plan §6 documents parallel-join smoke+ body markers (no Phase-3-must-Playwright for #2) — 2a9b2ca
- [x] 2.2 §2 Risk #2 cheapest layer names smoke+ / extended smoke, not e2e-as-required — 2a9b2ca
- [x] 2.3 §2 Source column has no new file:line anchors — 2a9b2ca

#### Manual

- [x] 2.4 §6 cookbook is actionable for a new contributor without research.md — 2a9b2ca
- [x] 2.5 “200 on detail = graph OK” remains challenged in guidance — 2a9b2ca
