---
date: 2026-11-26T00:13:25+01:00
researcher: Arczi
git_commit: 7b0eeeae44c77983f8276b089ee7b3d86bea2350
branch: master
repository: apicius
topic: "Ground Phase 3 Risks #2 (recipe graph UI) and #4 (inventories SSR gap)"
tags: [research, codebase, recipe-graph, inventories, e2e, smoke, testing-recipe-graph-ui]
status: complete
last_updated: 2026-11-26
last_updated_by: Arczi
---

# Research: Ground Phase 3 Risks #2 and #4

**Date**: 2026-11-26T00:13:25+01:00  
**Researcher**: Arczi  
**Git Commit**: 7b0eeeae44c77983f8276b089ee7b3d86bea2350  
**Branch**: master  
**Repository**: apicius

## Research Question

Ground rollout Phase 3 of `context/foundation/test-plan.md` for Risks #2 (detail graph unreadable / list-only / lost parallel joins) and #4 (inventories empty or inconsistent with graph — UI only if unit insufficient). For each risk: locate the real failure path, verify or correct response guidance, find existing tests, pick the cheapest useful layer, and flag speculative or misleading hot-spot evidence.

## Summary

Neither risk is speculative on this tree. Risk #2 fails in SSR HTML for the flow-document on `/recipes/[slug]`, not in migrations or smoke status checks. Risk #4’s derive math is already unit-covered; the remaining gap is SSR/UI wiring. Guidance intent for both risks holds; the planned **e2e-as-cheapest-for-#2** layer is over-escalated — signed smoke with body markers on a parallel-join seed can prove stages, labeled edges, and join cues. Thin inventory body markers are justified only for the SSR gap, with a hand seed oracle (not a derive mirror).

## Detailed Findings

### Risk #2 — Detail graph failure path

**Route / wiring.** On this inspected path, `src/pages/recipes/[slug].astro` is SSR (`prerender = false`), loads `getRecipeBySlug`, and on `mode === "ok"` renders `RecipeFlowDocument` with `recipe.nodes` / `recipe.edges` ([src/pages/recipes/[slug].astro:10-29](src/pages/recipes/[slug].astro), [61-77](src/pages/recipes/[slug].astro)). Nodes and edges are loaded in `loadDetail` from `recipe_nodes` / `recipe_edges` ([src/lib/services/recipes.ts:112-155](src/lib/services/recipes.ts)).

**What “graph” means in product UI.** On this inspected path there is no canvas/React Flow renderer under `src/`. `RecipeFlowDocument.astro` is the only graph UI: stage jump-nav + vertical stage sections + per-stage incoming edge cards with `edge.label` ([src/components/RecipeFlowDocument.astro:38-228](src/components/RecipeFlowDocument.astro)). Parallel joins are computed by `findParallelJoins` (≥2 distinct **stage→stage** predecessors; ingredient-only multi-in excluded) ([src/lib/recipe-flow-join.ts:28-57](src/lib/recipe-flow-join.ts)). When a join exists, the stage section sets `data-parallel-join="true"`, shows an SVG cue (`data-join-cue`), and lays incoming edges in a multi-column grid ([src/components/RecipeFlowDocument.astro:77-173](src/components/RecipeFlowDocument.astro)).

**Concrete failure modes (200 ≠ graph OK).** On this inspected path the page never sets `Astro.response.status`, so `ok` / `not-found` / `error` all render under the default HTTP status ([src/pages/recipes/[slug].astro:16-29](src/pages/recipes/[slug].astro), [43-85](src/pages/recipes/[slug].astro)). Observable regressions for Risk #2 on `mode === "ok"`:

1. Empty stages → copy “This recipe has no cooking stages yet.” ([RecipeFlowDocument.astro:73-74](src/components/RecipeFlowDocument.astro)).
2. Stages present, edges missing/wrong → stage list without useful incoming labeled edges / “No incoming steps.” ([159-160](src/components/RecipeFlowDocument.astro)).
3. Parallel stage→stage join lost → no `data-parallel-join`, no `data-join-cue`, edges may look like a plain vertical “From” list ([79-94](src/components/RecipeFlowDocument.astro), [163-172](src/components/RecipeFlowDocument.astro)).
4. Missing `from` node for an edge → that edge card is skipped (`if (!from) return null`) ([174-176](src/components/RecipeFlowDocument.astro)).

**Seed oracle for parallel join.** Catalog topology lives in `supabase/seed.sql` (not in migrations). Slugs called out in the seed header: `scrambled-eggs`, `weeknight-pasta`, `garlic-butter-toast` ([supabase/seed.sql:2](supabase/seed.sql)). For parallel stage→stage joins on this seed file: `weeknight-pasta` (Cooked pasta + Tomato sauce → Plated pasta; edge labels include `Drain and add pasta` / `Toss with sauce`) ([74-138](supabase/seed.sql)); `garlic-butter-toast` also joins two stage branches ([200-202](supabase/seed.sql)). `scrambled-eggs` is linear / ingredient multi-in — **excluded** from `findParallelJoins` by design ([recipe-flow-join.ts:29-31](src/lib/recipe-flow-join.ts)). Smoke’s detail happy path currently uses `scrambled-eggs` with **status 200 only** ([scripts/smoke.mjs:210](scripts/smoke.mjs)) — exactly the challenged assumption “200 on detail = graph OK.”

**Guidance verdict (#2).**

| Guidance cell | Verdict |
|---|---|
| Prove stages + labeled edges on a known parallel-join seed; list-only must fail | **Hold** — assert stage labels (e.g. `Cooked pasta`, `Tomato sauce`, `Plated pasta`), edge labels at the join, and join markers (`data-parallel-join` / `data-join-cue`) on `weeknight-pasta` (or `garlic-butter-toast`). |
| Challenge “200 on detail = graph OK” | **Hold** — current smoke detail step is the anti-pattern ([smoke.mjs:210](scripts/smoke.mjs)). |
| Avoid snapshot without node/edge assertions | **Hold**. |
| Likely cheapest layer: e2e | **Correct downward** — on this inspected path, join/stage/edge markers are SSR HTML attributes and text. Signed smoke with `readBody: true` on `/recipes/weeknight-pasta` can assert those markers without Playwright. Playwright remains optional if Phase 3 also wants client-only UX (e.g. amount toggle via `:has` CSS at [RecipeFlowDocument.astro:231-239](src/components/RecipeFlowDocument.astro)), which is **outside** the Risk #2 wording. |

### Risk #4 — Inventories failure path (unit vs SSR)

**Derive / DTO.** Sole transform SUT on this inspected path: `deriveInventories` maps ingredient nodes → `RecipeIngredient[]` and unique-sorted edge `tools` / `skills` ([src/lib/services/derive-inventories.ts:13-30](src/lib/services/derive-inventories.ts)). `loadDetail` calls derive and spreads inventories onto `RecipeDetail` ([recipes.ts:146-155](src/lib/services/recipes.ts)). DTO fields: `ingredients`, `tools`, `skills` on `RecipeDetail` ([src/types.ts:40-46](src/types.ts)); ingredient amount/unit/note nullable ([31-37](src/types.ts)).

**SSR / UI.** The detail page does **not** re-derive; it passes DTO fields into `RecipeInventories` ([slug].astro:81). Empty arrays render the copy “None required” for each of the three sections ([RecipeInventories.astro:26-67](src/components/RecipeInventories.astro)). Per-edge tools/skills also appear inside the flow document cards separately from the sidebar inventories ([RecipeFlowDocument.astro:179-217](src/components/RecipeFlowDocument.astro)).

**Existing unit coverage.** The only product unit file on this tree for inventories is `src/lib/services/derive-inventories.test.ts`, run by `npm run test:unit` ([package.json:14](package.json)). Oracles are hand literals, including a scrambled-eggs seed-shape case ([derive-inventories.test.ts:268-298](src/lib/services/derive-inventories.test.ts)) — not an implementation mirror of `uniqueSorted`. Phase 1 archive explicitly left inventory **HTML/SSR** out of scope and closed #4 for derive/DTO ([context/archive/2026-11-25-testing-critical-path-foundation/research.md](context/archive/2026-11-25-testing-critical-path-foundation/research.md) Inventories section; plan “Thin HTML smoke for inventarze … not needed to close Phase 1 #4”).

**SSR gap unit cannot catch.** On this inspected path, unit green still allows: omitting `<RecipeInventories>` or wrong props at [slug].astro:81; failing to spread inventories in `loadDetail`; UI empty/misformat via `quantityLabel` ([RecipeInventories.astro:12-17](src/components/RecipeInventories.astro)); live DB/seed drift vs hand fixtures. Smoke detail has **no** inventory body assertions ([smoke.mjs:210](scripts/smoke.mjs)).

**Guidance verdict (#4).**

| Guidance cell | Verdict |
|---|---|
| Prove inventories match DTO contract; empty = explicit none | **Hold** for derive (already unit). For SSR, assert visible labels / “None required” against a **hand** seed oracle, not against calling `deriveInventories` in the test. |
| Challenge “UI list = derive OK” without independent oracle | **Hold**. |
| Avoid implementation-mirror of derive | **Hold**. |
| Unit primary; thin UI only if unit cannot catch | **Hold, and unit cannot catch SSR wiring** — a thin signed smoke/body (or e2e) check is justified for wire proof, not for re-testing derive math. Do not escalate to a heavy e2e suite solely for #4. |
| Likely cheapest layer for remaining gap | **Correct to thin smoke body markers** (same session as #2), not a second derive unit and not Playwright-by-default. |

### Existing tests and stack (Phase 3 surface)

| Layer | Present on this tree? | Covers #2 / #4? |
|---|---|---|
| unit `node:test` | Yes — `derive-inventories.test.ts` via `test:unit` | #4 derive only; no `recipe-flow-join` / Astro tests |
| smoke `scripts/smoke.mjs` | Yes — anon detail 302; signed detail **200 only** | Neither graph markers nor inventories |
| Playwright / e2e | **Absent** — no `@playwright/test` in `package.json` dependencies/scripts inspected; no `playwright.config.*` found in this pass | None yet |

### Hot-spot / likelihood evidence

- **`src/`** — real failure home for both risks on this inspected path (`RecipeFlowDocument.astro`, `recipe-flow-join.ts`, `RecipeInventories.astro`, `[slug].astro`, `derive-inventories.ts`, `recipes.ts`).
- **`scripts/`** — **misleading as failure home** for #2/#4: smoke proves gate + feed catalog + detail HTTP status, not graph/inventory render. Useful as the **test harness** to extend, not as churn evidence of the bug.
- **`supabase/migrations/`** — **misleading for catalog topology**: inspected migration name `recipe_graph_seed` is schema/RLS-oriented; recipe rows/joins live in `supabase/seed.sql`. A migration-only scan would miss the parallel-join seed shapes needed as oracles.
- Risks themselves are **not speculative**: archive `recipe-graph-detail` already framed “spłaszcza się do listy” without visible parallelism; Phase 1 left SSR inventarze open.

## Code References

- `src/pages/recipes/[slug].astro:10-29,61-81` — SSR detail modes; mounts flow + inventories
- `src/components/RecipeFlowDocument.astro:38-228,231-239` — stages, edges, join markers, amount toggle CSS
- `src/lib/recipe-flow-join.ts:28-57` — parallel join definition (stage→stage only)
- `src/lib/services/recipes.ts:112-175` — load nodes/edges; derive attach; getRecipeBySlug
- `src/lib/services/derive-inventories.ts:13-30` — inventory transform
- `src/components/RecipeInventories.astro:12-67` — sidebar lists + “None required”
- `src/types.ts:31-46` — RecipeIngredient / RecipeDetail inventory fields
- `supabase/seed.sql:2,74-138,200-202` — seed slugs; parallel-join shapes
- `scripts/smoke.mjs:149-150,210` — anon detail gate; signed detail status-only
- `package.json:14` — `test:unit` → derive suite only
- `src/lib/services/derive-inventories.test.ts:268-298` — scrambled-eggs hand oracle

## Architecture Insights

- Product “graph” on detail is an **SSR flow-document** (stages + labeled incoming edges), with SVG join cues as progressive enhancement for parallel stage joins — matching archive `recipe-graph-detail` (P1 flow-document; SVG optional polish).
- Inventories are a **read-model** derived once in the service layer; UI is a pass-through. Edge meta (tools/skills on cards) and sidebar inventories share source data but are separate render surfaces.
- Cost × signal for Phase 3: extend the existing signed smoke session before introducing Playwright, unless browser interaction itself becomes a stated requirement.

## Historical Context (from prior changes)

- `context/archive/2026-10-20-recipe-graph-detail/` — chose SSR flow-document; UI must show multi-in / parallelism or the graph collapses to a list; inventories from DTO without re-derive (**supported** by current `[slug].astro` + components).
- `context/archive/2026-10-05-recipe-graph-seed/` — graph as source of truth; derive at read; seed includes parallel join (**supported** by `seed.sql` weeknight-pasta / garlic-butter-toast).
- `context/archive/2026-11-25-testing-critical-path-foundation/` — closed #4 for **unit derive**; explicitly out of scope: thin HTML inventory smoke (**supported**; gap remains for Phase 3 optional wire proof).
- `context/archive/2026-11-25-testing-auth-session-path/` — Playwright deferred for Risk #2 graph UI, not required for Risk #1 (**supported**; Playwright still absent).
- `context/foundation/test-plan.md` §3 Phase 3 — e2e for #2; #4 UI only if unit insufficient (**partial**: intent OK; cheapest-layer cell for #2 overstates e2e need given SSR-visible markers).

## Related Research

- `context/archive/2026-11-25-testing-critical-path-foundation/research.md` — Phase 1 grounding for #3–#6 and derive #4
- `context/archive/2026-11-25-testing-auth-session-path/research.md` — Phase 2; Playwright deferred for #2
- `context/archive/2026-10-20-recipe-graph-detail/research.md` — product shape of flow-document / parallel joins

## Open Questions

- Product choice for Phase 3: **smoke+ body markers only** vs **also introduce Playwright** for graph UX (amount toggle, a11y tree). Research recommends smoke+ as sufficient for Risks #2/#4 as worded; Playwright is optional escalation, not required evidence.
- Whether inventory wire proof should run on `weeknight-pasta` (same slug as #2) or `scrambled-eggs` (already has a unit oracle) — either works if the HTML oracle is hand-transcribed from `seed.sql`, not from `deriveInventories`.
- Not measured live in this pass: actual HTTP status codes for not-found/error modes; RLS vs empty-graph incidence in preview.
