# Recipe graph detail (S-03) Implementation Plan

## Overview

Deliver S-03: an authenticated, ToS-gated recipe detail page at `/recipes/[slug]` that presents an existing `RecipeDetail` as a readable flow-document graph (ingredient/stage vertices, technique edges) with inventories for ingredients (quantities), culinary tools, and skills — enough to cook from without reconstructing the plan from prose (US-01, FR-004–007).

## Current State Analysis

- F-01 data contract and read path are done: `getRecipeBySlug` / `getRecipeById` return `RecipeDetail` (summary + sorted `nodes`/`edges` + derived `ingredients` / `tools` / `skills`) via cookie SSR client + RLS (`src/lib/services/recipes.ts`, `src/lib/services/derive-inventories.ts`, `src/types.ts`).
- Seed catalog has three shapes: linear (`scrambled-eggs`), parallel join (`weeknight-pasta`), short mix (`garlic-butter-toast`) — `supabase/seed.sql`.
- S-02 feed lists summaries and links to `/recipes/${slug}` (`src/components/RecipeFeed.astro`); there is **no** `src/pages/recipes/**` route yet (404).
- `PROTECTED_ROUTES` is only `["/dashboard", "/feed"]` (`src/middleware.ts:5`). Roadmap S-03 and feed follow-ups require gating `/recipes` when detail lands.
- No graph visualization library in `package.json`. Research recommends SSR flow-document (P1) with SVG only for parallel joins; React Flow / similar is escalation, not default (`context/changes/recipe-graph-detail/research.md`).
- Smoke proves auth → `/feed` but does not hit `/recipes/*` (`scripts/smoke.mjs`).

## Desired End State

After this plan:

1. Signed-in, ToS-accepted users opening `/recipes/<slug>` see title/description, three inventory sections, and a readable flow-document graph of that recipe’s nodes/edges.
2. Anonymous or terms-incomplete users hitting any `/recipes…` path redirect to sign-in (same middleware rules as `/feed`).
3. Unknown slug → distinct not-found UI; service/client failure → distinct error UI (feed-style modes).
4. Empty `tools` / `skills` still render a section with an explicit “none required” (or equivalent) message; ingredients always listed from DTO.
5. Graph is document-scrolled with stage anchors; ingredient quantities default to list-only, with a toggle that also shows amount/unit on ingredient nodes.
6. Parallel joins (pasta) get SVG branch cues when Phase 4 ships; if time is cut, Phase 4 may be deferred without dropping gate, inventories, or HTML flow.
7. Smoke covers anonymous `/recipes/…` redirect and signed-in detail 200 for a known seed slug; derive unit tests still pass; FR-004 phone legibility verified manually.

### Key Discoveries:

- Detail payload is complete for UI — do not add REST or re-derive inventories in the page (`src/types.ts:40-46`, `derive-inventories.ts:13-30`).
- `PROTECTED_ROUTES` uses `startsWith` — adding `"/recipes"` gates `/recipes` and `/recipes/[slug]` (`src/middleware.ts:5,19`).
- Feed mode pattern to mirror: `ok | empty | error` with try/catch around the service (`src/pages/feed/index.astro:11-26`); detail needs `ok | not-found | error` (`null` vs throw).
- `position` is display order, not x/y — layout coordinates are UI-only (`research.md` §4).
- Multi-in and parallel join must stay visible or the graph collapses to a list (`supabase/seed.sql:73-138`, research §4).

## What We're NOT Doing

- Graph libraries (React Flow, Cytoscape, D3, Mermaid runtime) as the default renderer.
- New schema, seed rewrites, or separate inventory tables (F-01 SoT + derive stays).
- REST `/api/recipes`, client-side refetch of the graph, or `/recipes` index listing.
- FR-008 search/filter; favorites/cooked; UGC/authoring; DAG enforcement in DB.
- Ambition/skill-progression tracks; social features.
- Replacing the feed or changing post-login landing.

## Implementation Approach

Reuse `getRecipeBySlug` on an Astro SSR page (`prerender = false`) with the cookie Supabase client — same pattern as `/feed`. Gate `/recipes` in middleware first so detail never ships public. Present inventories from DTO fields. Render the graph as an HTML flow document (stages as milestones, edges as labeled connections) with `id` anchors on stages and a TOC/jump list. Prepare ingredient amount/unit in node markup but hide by default; a page-local toggle reveals them (CSS/`details`/minimal script — avoid a heavy island unless necessary). Add SVG overlays or inline SVG only for parallel-join clarity in a dedicated later phase that can be cut. Extend smoke for gate + happy-path detail.

## Critical Implementation Details

- **Amount toggle:** Default view matches PRD (quantities on the ingredients list only). Markup for node amounts must exist so the toggle can enable the denser node labels without a second data fetch. Prefer progressive enhancement (checkbox + CSS) over a React island unless interaction forces it.
- **Null client vs null recipe vs throw:** `createClient` null or thrown `getRecipeBySlug` → `error` mode; `getRecipeBySlug` returns `null` → `not-found`. Do not conflate these.
- **Phase 4 cut order:** If time runs out, ship Phases 1–3 + 5 without SVG join polish; do not drop inventories, gate, or HTML flow.

---

## Phase 1: Gate + page load

### Overview

Protect `/recipes` and stand up `/recipes/[slug]` that loads `RecipeDetail` with distinct ok / not-found / error modes (graph and inventories can be stubs or minimal chrome until later phases).

### Changes Required:

#### 1. Middleware protection

**File**: `src/middleware.ts`

**Intent**: Close the S-02 carry-over so feed links to detail are not public once the page exists.

**Contract**: `PROTECTED_ROUTES` includes `"/recipes"` alongside `"/dashboard"` and `"/feed"`. Existing `startsWith` behavior gates all `/recipes…` paths.

#### 2. Detail SSR page shell

**File**: `src/pages/recipes/[slug].astro` (new)

**Intent**: Authenticated SSR entry that resolves a catalog recipe by slug without REST.

**Contract**:
- `prerender = false`.
- Build cookie client via `createClient(Astro.request.headers, Astro.cookies)`.
- Call `getRecipeBySlug(client, slug)` when client is non-null.
- Modes: `ok` (detail present), `not-found` (`null`), `error` (null client or thrown error).
- On `ok`, page has access to full `RecipeDetail` for later phases (may render title only in this phase).
- Use shared `Layout` / `Topbar` consistent with feed.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `PROTECTED_ROUTES` contains `"/recipes"`
- File `src/pages/recipes/[slug].astro` exists with `prerender = false`

#### Manual Verification:

- Anonymous `GET /recipes/scrambled-eggs` redirects to `/auth/signin`
- Signed-in user with known slug gets 200 and sees recipe title (or clear ok shell)
- Unknown slug shows not-found UI (not the error UI)
- Forced service failure / misconfig path shows error UI distinct from not-found

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Inventories

### Overview

Surface the three readiness inventories from `RecipeDetail` beside/below the (possibly still minimal) graph region, including explicit empty states for tools and skills.

### Changes Required:

#### 1. Inventory presentation

**File**: `src/pages/recipes/[slug].astro` and/or new Astro component(s) under `src/components/` (e.g. `RecipeInventories.astro`)

**Intent**: Let the cook judge readiness before cooking — FR-005–007 — without reimplementing derive rules.

**Contract**:
- Read `recipe.ingredients`, `recipe.tools`, `recipe.skills` from the loaded DTO only.
- Ingredients: show label + amount/unit (and note if present/useful).
- Tools and skills: list unique strings as provided; if array length is 0, still render the section heading with an explicit empty message (e.g. “None required”).
- Layout: graph region remains primary; on wide viewports inventories sit alongside; on narrow viewports inventories stack under the graph region (agreed split). Phase 2 may place inventories in their final slots even if the graph body is still a placeholder.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- Existing derive unit tests still pass (`src/lib/services/derive-inventories.test.ts` via the project’s usual test runner for that file)

#### Manual Verification:

- For each seed recipe, ingredients list matches catalog quantities
- A recipe edge set with empty tools or skills still shows the section + empty message
- Desktop: inventories appear beside the graph region; mobile width: inventories below it

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Flow-document graph

### Overview

Replace the graph placeholder with an SSR HTML flow document: stages as milestones, edges as labeled technique connections, stage anchors + jump list, and a default-off toggle for amounts on ingredient nodes.

### Changes Required:

#### 1. Flow-document renderer

**File**: new Astro component(s) under `src/components/` (e.g. `RecipeFlowDocument.astro`) wired from `[slug].astro`

**Intent**: Make the execution graph the primary readable plan (FR-004) without a graph library.

**Contract**:
- Consume `recipe.nodes` and `recipe.edges` in service sort order; do not invent a second SoT.
- Distinguish `ingredient` vs `stage` visually; edge `label` is the technique/step text; optional display of edge tools/skills is secondary to the dedicated inventory lists.
- Preserve multi-input and parallel structure in HTML structure (do not flatten pasta into a single numbered list that hides the join).
- Each stage node has a stable `id` suitable for in-page anchors; page includes a stage jump list linking to those ids.
- Ingredient nodes always expose label; amount/unit markup is present but **hidden by default**.
- A clearly labeled control toggles visibility of node amounts (on = show amount/unit on ingredient nodes; off = list-only quantities). No extra network request.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `npm run build` succeeds

#### Manual Verification:

- `scrambled-eggs` and `garlic-butter-toast` read as a coherent flow (not a prose wall)
- Stage jump links scroll to the correct stage section
- Amount toggle off: node labels without quantities; ingredients list still shows quantities
- Amount toggle on: ingredient nodes show amount/unit; list still correct
- Usable by scrolling on a phone-width viewport (no library pan/zoom required)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: SVG parallel joins

### Overview

Add targeted SVG (or SVG-in-HTML) cues so parallel branches and joins (especially `weeknight-pasta`) read as a graph, not a flattened document. First scope cut if time runs out.

### Changes Required:

#### 1. Parallel-join visual layer

**File**: flow-document component(s) from Phase 3 (and optional small helper module under `src/lib/` if layout math is non-trivial)

**Intent**: Address research risk that HTML-only flow under-communicates parallel joins.

**Contract**:
- Enhance — do not replace — the Phase 3 HTML flow; inventories and anchors remain.
- At minimum, `weeknight-pasta` shows two converging branches into the plated/join stage in a way a cook can see without reading edge text alone.
- Still SSR-first; no new graph library dependency.
- If this phase is deferred, document the deferral in change Notes; Phases 1–3 + 5 remain the ship bar.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `npm run build` succeeds
- No new graph-visualization package appears in `package.json` dependencies

#### Manual Verification:

- On `weeknight-pasta`, parallel pasta vs sauce paths and the join are visually apparent
- Phone-width: join cue remains legible without horizontal pan of a canvas library
- Linear seeds still look clean (SVG does not clutter scrambled-eggs)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. This phase may be explicitly skipped under the agreed time-cut rule; if skipped, mark Progress manual/automated items cancelled only via the normal implement workflow notes — do not silently claim FR-004 join polish done.

---

## Phase 5: Verification

### Overview

Extend automated smoke for the detail gate and happy path; confirm end-to-end US-01 path and phone legibility manually.

### Changes Required:

#### 1. Smoke coverage

**File**: `scripts/smoke.mjs`

**Intent**: Prove `/recipes` is gated and a known seed detail renders for a signed-in session.

**Contract**:
- Anonymous `GET /recipes/<known-slug>` → 302 to `/auth/signin` (same style as feed/dashboard checks).
- After magic-link session, `GET /recipes/<known-slug>` → 200 (use a seed slug such as `scrambled-eggs`).
- Keep existing feed/dashboard assertions.

#### 2. Docs touch-up (only if README still claims detail is future/404)

**File**: `README.md` (if it documents feed→detail)

**Intent**: Avoid stale “detail later” wording once S-03 ships.

**Contract**: README describes that recipe cards open a gated graph detail page; no false 404 promise.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `npm run build` succeeds
- `npm run smoke` passes against a running preview/local server with local Supabase (includes new `/recipes` steps)

#### Manual Verification:

- Full path: magic link → terms → feed → open recipe → graph + inventories usable
- FR-004: on a phone-width device/emulator, graph remains legible and stage jumps work while “cooking”
- 404 vs error still distinct; empty tools/skills message still visible where applicable
- Amount toggle still defaults off

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before treating the change as implemented.

---

## Testing Strategy

### Unit Tests:

- Keep existing `derive-inventories` tests; do not duplicate derive logic in UI.
- Optional (not required): pure helper tests if Phase 4 extracts topo/layer math — only if a helper is introduced.

### Integration Tests:

- Smoke: anonymous redirect for `/recipes/<slug>`; authenticated 200 for seed slug; existing auth→feed path unchanged.

### Manual Testing Steps:

1. Sign in, open each of the three seed recipes from the feed; confirm inventories and flow.
2. Toggle amounts off/on; confirm list always has quantities.
3. Use stage jump links mid-page on phone width.
4. Hit `/recipes/no-such-recipe` signed-in → not-found; compare to error state if env/client broken.
5. Sign out; hit a detail URL → sign-in redirect.

## Performance Considerations

SSR detail for three small seed graphs is negligible. Avoid shipping a graph library bundle on Workers. Prefer CSS toggle over a large island for amounts.

## Migration Notes

No DB migrations. No seed changes required. Middleware gate is the only access-control delta.

## References

- Research: `context/changes/recipe-graph-detail/research.md`
- Roadmap S-03: `context/foundation/roadmap.md` (Change ID `recipe-graph-detail`)
- PRD FR-004–007 / US-01: `context/foundation/prd.md`
- Feed carry-over gate: `context/archive/2026-10-17-recipe-feed/follow-ups/review-fixes.md`
- Service: `src/lib/services/recipes.ts` (`getRecipeBySlug`)
- Feed pattern: `src/pages/feed/index.astro`
- Middleware: `src/middleware.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Gate + page load

#### Automated

- [x] 1.1 npm run lint passes — 9726579
- [x] 1.2 PROTECTED_ROUTES contains "/recipes" — 9726579
- [x] 1.3 File src/pages/recipes/[slug].astro exists with prerender = false — 9726579

#### Manual

- [x] 1.4 Anonymous GET /recipes/scrambled-eggs redirects to /auth/signin — 9726579
- [x] 1.5 Signed-in user with known slug gets 200 and sees recipe title (or clear ok shell) — 9726579
- [x] 1.6 Unknown slug shows not-found UI (not the error UI) — 9726579
- [x] 1.7 Forced service failure / misconfig path shows error UI distinct from not-found — 9726579

### Phase 2: Inventories

#### Automated

- [x] 2.1 npm run lint passes — bc82c6f
- [x] 2.2 Existing derive unit tests still pass — bc82c6f

#### Manual

- [x] 2.3 For each seed recipe, ingredients list matches catalog quantities — bc82c6f
- [x] 2.4 Empty tools or skills still show section + empty message — bc82c6f
- [x] 2.5 Desktop inventories beside graph region; mobile inventories below — bc82c6f

### Phase 3: Flow-document graph

#### Automated

- [x] 3.1 npm run lint passes — 0f5da2d
- [x] 3.2 npm run build succeeds — 0f5da2d

#### Manual

- [x] 3.3 scrambled-eggs and garlic-butter-toast read as a coherent flow — 0f5da2d
- [x] 3.4 Stage jump links scroll to the correct stage section — 0f5da2d
- [x] 3.5 Amount toggle off: nodes without quantities; list still has quantities — 0f5da2d
- [x] 3.6 Amount toggle on: ingredient nodes show amount/unit; list still correct — 0f5da2d
- [x] 3.7 Usable by scrolling on a phone-width viewport — 0f5da2d

### Phase 4: SVG parallel joins

#### Automated

- [x] 4.1 npm run lint passes — a167ef2
- [x] 4.2 npm run build succeeds — a167ef2
- [x] 4.3 No new graph-visualization package in package.json dependencies — a167ef2

#### Manual

- [x] 4.4 weeknight-pasta parallel paths and join are visually apparent — a167ef2
- [x] 4.5 Phone-width: join cue remains legible without canvas-library pan — a167ef2
- [x] 4.6 Linear seeds still look clean — a167ef2

### Phase 5: Verification

#### Automated

- [x] 5.1 npm run lint passes — 5c9f375
- [x] 5.2 npm run build succeeds — 5c9f375
- [x] 5.3 npm run smoke passes with new /recipes steps — 5c9f375

#### Manual

- [x] 5.4 Full path magic link → terms → feed → recipe → graph + inventories usable — 5c9f375
- [x] 5.5 FR-004 phone-width: graph legible and stage jumps work — 5c9f375
- [x] 5.6 404 vs error distinct; empty tools/skills message where applicable — 5c9f375
- [x] 5.7 Amount toggle still defaults off — 5c9f375
