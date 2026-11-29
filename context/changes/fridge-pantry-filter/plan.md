# Fridge pantry + matched feed (S-04) Implementation Plan

## Overview

Deliver S-04 / US-02: authenticated users manage a personal pantry (label-only CRUD) on `/feed` and see the catalog soft-sorted by how few ingredients they still need to buy, with each card listing missing labels. Empty pantry keeps today’s untargeted feed. Closes Builder CRUD + domain match without free-text search, synonyms, or quantities.

## Current State Analysis

- Feed SSR (`src/pages/feed/index.astro`) calls `listRecipes` and renders `RecipeFeed` with title/description only — no ingredient data, no pantry, no scores.
- Ingredient labels live on `recipe_nodes` (`type = 'ingredient'`) and are derived on detail via `deriveInventories` (`src/lib/services/derive-inventories.ts`). Feed never loads nodes.
- Mutations follow form POST + Zod + redirect (`src/pages/api/auth/signin.ts`, React islands under `src/components/auth/`). Middleware does not gate `/api/*` — handlers must check session themselves.
- Owner-scoped RLS pattern exists on `profiles` (`supabase/migrations/20261012231056_profiles_terms.sql`) but without DELETE; pantry needs full CRUD grants + policies.
- Unit tests: `npm run test:unit` runs only `derive-inventories.test.ts`. Smoke (`scripts/smoke.mjs`) proves auth → feed → detail markers; no pantry steps yet.
- PRD v2 FR-008/009 and roadmap M-2 S-04 (`fridge-pantry-filter`) are the product source of truth.

## Desired End State

After this plan:

1. Signed-in user with ToS can add, rename, and delete pantry labels on `/feed` (unique per user after normalize).
2. With a non-empty pantry, feed cards are soft-sorted: fewer missing ingredients first, then higher coverage %, then title/slug; each card shows all missing ingredient labels.
3. Empty pantry (or match unavailable) → same untargeted title→slug feed as M-1.
4. Pantry rows are owner-scoped via RLS; other users cannot read/write them.
5. Unit tests lock match/sort/normalize; smoke proves CRUD + matched feed markers after session; `test-plan.md` notes new risks.

### Key Discoveries:

- Feed has no ingredients today — `listRecipes` selects only summary columns (`src/lib/services/recipes.ts:92-109`); match needs a batch ingredient load (or join) for the small seed catalog.
- Label identity is free-text Title Case in seeds — normalize = trim + case-insensitive compare; no synonyms (PRD Non-Goal).
- Auth form/API is the mutation template — progressive enhancement POST + redirect query errors, not JSON REST.
- `PROTECTED_ROUTES` already covers `/feed` (`src/middleware.ts:5`); pantry UI stays on that page — no new route required for MVP.
- Profiles RLS is the template for `pantry_items`, but pantry must also `GRANT DELETE` and a delete policy.

## What We're NOT Doing

- Free-text catalog search by arbitrary ingredient/technique string.
- Synonym / ontology / ML ranking; quantity-aware matching.
- Separate `/pantry` page or drawer/Topbar overlay CRUD.
- Pantry quantities/units; multi-select from a forced seed dictionary (free-text labels OK).
- Changing recipe graph detail, seed catalog content, or auth/magic-link flow.
- Public production deploy / Cloudflare URL wiring (parked nice-to-have).
- Favorites, cooked status, UGC recipes.

## Implementation Approach

Add a `pantry_items` table with owner RLS and unique normalized label per user. Pure helpers: `normalizePantryLabel` + `matchPantryToRecipe` / sort comparator (missing count ↑, coverage % ↓, title/slug). Services: pantry CRUD via cookie client; feed path loads summaries + ingredient label sets, attaches match DTO when pantry non-empty. UI: pantry panel + enriched cards on `/feed` using form POST APIs (add/update/delete) mirroring auth. Tests: unit for pure match; extend `test:unit`; smoke after session for CRUD + body markers for missing/sort; update `test-plan` risk note.

## Critical Implementation Details

- **Empty pantry must not filter:** When pantry is empty, skip match enrichment and keep `listRecipes` title→slug order — do not treat “0 matches” as an empty catalog.
- **Normalize before uniqueness and match:** Persist a stable unique key (e.g. store display `label` plus enforce uniqueness on normalized form, or normalize on write). Compare with the same normalize function used in unit tests — `Eggs` ≡ `eggs` ≡ ` Eggs `.
- **API auth:** Each `/api/pantry/*` handler must `getUser` (and fail closed) even though middleware ignores `/api`; rely on RLS as backstop, not as the only check.
- **Feed ingredient load:** Prefer one query of ingredient nodes for listed recipe ids (or a service helper), not N× `getRecipeBySlug`, so the three-seed catalog stays within “few seconds”.

---

## Phase 1: Schema + domain

### Overview

Introduce pantry persistence and the pure match/sort rule with unit coverage before any UI.

### Changes Required:

#### 1. Pantry migration

**File**: `supabase/migrations/<timestamp>_pantry_items.sql` (new)

**Intent**: Store per-user pantry labels with full CRUD RLS so Builder ownership is real.

**Contract**:
- Table `public.pantry_items`: `id` (identity PK), `user_id` → `auth.users` ON DELETE CASCADE, `label` text not null, `created_at` / `updated_at`.
- Uniqueness: one logical label per user after normalize (unique index on `(user_id, lower(trim(label)))` or equivalent).
- `REVOKE ALL` from anon/authenticated; `GRANT SELECT, INSERT, UPDATE, DELETE` to authenticated; RLS policies `*_own` with `user_id = auth.uid()` for select/insert/update/delete (with check on write).

#### 2. Types + normalize/match helpers

**File**: `src/types.ts`, `src/lib/services/pantry-match.ts` (new), optionally `src/lib/services/pantry.ts` stubs

**Intent**: Define the domain rule once so feed UI and tests cannot drift.

**Contract**:
- `normalizePantryLabel(raw: string): string` — trim + case-fold (locale-safe lower).
- Match input: pantry labels + recipe ingredient labels → `{ missingLabels: string[]; matchedCount; recipeIngredientCount; missingCount; coverage }` where coverage = matchedCount / recipeIngredientCount (1 if recipe has 0 ingredients).
- Sort key: missingCount ascending, coverage descending, then title ascending, slug ascending.
- Feed card DTO extends summary with match fields when pantry non-empty (e.g. `missingLabels`, `missingCount`, `coverage`).

#### 3. Unit tests + npm script

**File**: `src/lib/services/pantry-match.test.ts` (new), `package.json`

**Intent**: Lock normalize, uniqueness semantics for compare, sort remis rule, empty-recipe / empty-pantry edge cases.

**Contract**: `npm run test:unit` runs both `derive-inventories.test.ts` and `pantry-match.test.ts` (node:test). Cases include: case/trim equivalence; remis missingCount → higher coverage wins; remis coverage → title/slug; empty pantry comparator unused / identity order documented.

### Success Criteria:

#### Automated Verification:

- Migration applies on local Supabase (`npx supabase db reset` or migrate) without error
- `npm run test:unit` passes including new pantry-match cases
- `npm run lint` passes

#### Manual Verification:

- In Supabase SQL or studio: insert two rows for same user with `Eggs` / `eggs` fails unique constraint (or second write rejected as designed)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Pantry CRUD on feed

### Overview

Let the user manage pantry labels on `/feed` via form POST APIs and a panel above the recipe list.

### Changes Required:

#### 1. Pantry service

**File**: `src/lib/services/pantry.ts` (new)

**Intent**: Cookie-client CRUD respecting RLS; never use service role in app paths.

**Contract**: `listPantry`, `addPantryItem`, `updatePantryItem`, `deletePantryItem` — throw or return typed errors on PostgREST failure; unique violation surfaced as user-facing message.

#### 2. API routes

**File**: `src/pages/api/pantry/add.ts`, `update.ts`, `delete.ts` (or one action router — prefer small explicit files matching auth style)

**Intent**: Progressive-enhancement mutations with Zod validation and redirect back to `/feed`.

**Contract**: `prerender = false`; require authenticated user; parse form fields; on success redirect `/feed` (optional hash/query for panel); on error redirect `/feed?pantry_error=…`. No JSON API required.

#### 3. Feed pantry panel UI

**File**: `src/pages/feed/index.astro`, new components under `src/components/` (Astro and/or React island for form UX), `src/components/Topbar.astro` only if a tiny cue is needed (not a separate nav target)

**Intent**: One-screen US-02 — manage fridge without leaving feed.

**Contract**:
- Load pantry with cookie client alongside recipes.
- Panel: list current labels with rename + delete; add field for new label.
- Show `pantry_error` from query when present.
- Empty pantry panel still renders (invite to add items); feed list below unchanged until Phase 3 wires match.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `npx astro check` passes (or project-equivalent typecheck used in CI)

#### Manual Verification:

- Signed-in: add label → appears in panel after redirect
- Rename and delete work; duplicate normalized label shows error
- Anonymous still cannot use `/feed` (existing gate)
- Empty pantry: feed still lists all seed recipes in title order

**Implementation Note**: Pause for human confirmation before Phase 3.

---

## Phase 3: Matched feed cards

### Overview

Wire soft sort and missing-ingredient display into feed cards when pantry is non-empty.

### Changes Required:

#### 1. Feed data path with ingredients + match

**File**: `src/lib/services/recipes.ts` and/or `src/lib/services/pantry-match.ts`, `src/pages/feed/index.astro`

**Intent**: Attach coverage/missing to each summary and reorder for the soft-sort rule without changing detail pages.

**Contract**:
- Batch-load ingredient labels for recipes in the feed.
- If pantry empty → pass summaries in existing order to `RecipeFeed`.
- If pantry non-empty → compute match per recipe, sort, pass enriched DTO (include `missingLabels`, `missingCount`, and enough for optional coverage display).

#### 2. RecipeFeed card UI

**File**: `src/components/RecipeFeed.astro` (and types)

**Intent**: Show “what’s missing / to buy” on each position so the soft rank is explainable.

**Contract**: When match present, card shows all `missingLabels` (and a short missing-count or coverage cue). Links to `/recipes/${slug}` unchanged. Empty vs error catalog modes unchanged. Do not hide recipes with high missing counts (soft sort only).

### Success Criteria:

#### Automated Verification:

- `npm run test:unit` still passes
- `npm run lint` passes
- `npm run build` succeeds with env as in CI

#### Manual Verification:

- Pantry with `Eggs` only: recipes needing fewer other ingredients rank higher; cards list missing labels
- Clear pantry (delete all): order returns to title→slug; cards lose missing lists
- Recipe fully covered: missing list empty / “nothing to buy” cue; ranks at top among peers

**Implementation Note**: Pause for human confirmation before Phase 4.

---

## Phase 4: Smoke + docs

### Overview

Automate the US-02 wire and keep foundation docs aligned with shipped risks.

### Changes Required:

#### 1. Smoke extensions

**File**: `scripts/smoke.mjs`

**Intent**: Prove pantry CRUD + matched feed from the user/HTTP perspective after magic-link session (no mailbox UI).

**Contract**: After signed-in feed 200: POST add pantry item → feed body includes match/missing markers for a known seed oracle; optional delete/cleanup; anonymous still gated. Prefer hand-oracle markers (stable strings/data attributes) over brittle full HTML snapshots.

#### 2. Test plan + package script hygiene

**File**: `context/foundation/test-plan.md`, `package.json` if not finished in Phase 1

**Intent**: Record pantry/match risks so future work does not treat FR-008 as parked.

**Contract**: Add or refresh risk rows for pantry ownership leakage and wrong soft-sort/missing display; point Phase/status at this change. Ensure CI `test:unit` includes pantry-match tests.

#### 3. README touch (minimal)

**File**: `README.md`

**Intent**: Document that `/feed` includes pantry + match for signed-in users.

**Contract**: Short note under project structure or scripts — no marketing rewrite.

### Success Criteria:

#### Automated Verification:

- `BASE_URL=… npm run smoke` passes including new pantry steps (local Supabase + preview as CI)
- CI-equivalent: lint, unit, build, smoke job green locally

#### Manual Verification:

- Manual pass of US-02: add 2–3 labels → feed order/missing lists feel right → open a recipe graph still works
- Spot-check: second user (or RLS via SQL) cannot see first user’s pantry rows

**Implementation Note**: After Phase 4, change is ready for `/10x-impl-review` / archive when Progress is complete.

---

## Testing Strategy

### Unit Tests:

- `normalizePantryLabel` trim/case
- Match: full cover, partial cover, no overlap, empty recipe ingredients
- Sort: missingCount, then coverage, then title/slug remis

### Integration / smoke:

- Auth session → add pantry → feed body markers for missing/sort oracle
- Gate unchanged for anonymous `/feed`

### Manual Testing Steps:

1. Sign in → `/feed` → add `Eggs`, `Butter` → observe sort + missing lists
2. Rename / delete items → feed updates
3. Try duplicate `eggs` → error, no second row
4. Delete all → untargeted feed restored
5. Open a recipe detail → graph/inventories unchanged

## Performance Considerations

Seed catalog is tiny (3 recipes). Batch ingredient fetch once per feed request. Avoid per-card detail fetches. Stay within existing “few seconds” feed NFR.

## Migration Notes

New table only; no backfill. Local: apply migration / `supabase db reset`. No production user data assumed yet.

## References

- PRD: `context/foundation/prd.md` (v2 — US-02, FR-008, FR-009)
- Roadmap: `context/foundation/roadmap.md` (M-2 S-04)
- Prior feed plan pattern: `context/archive/2026-10-17-recipe-feed/plan.md`
- Derive inventories: `src/lib/services/derive-inventories.ts`
- Profiles RLS: `supabase/migrations/20261012231056_profiles_terms.sql`
- Smoke: `scripts/smoke.mjs`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Schema + domain

#### Automated

- [x] 1.1 Migration applies on local Supabase without error — 8684242
- [x] 1.2 npm run test:unit passes including pantry-match cases — 8684242
- [x] 1.3 npm run lint passes — 8684242

#### Manual

- [x] 1.4 Duplicate normalized labels rejected at DB or write path — 8684242

### Phase 2: Pantry CRUD on feed

#### Automated

- [x] 2.1 npm run lint passes — f84d01b
- [x] 2.2 npx astro check passes — f84d01b

#### Manual

- [x] 2.3 Add / rename / delete pantry labels on /feed — f84d01b
- [x] 2.4 Duplicate label shows error; empty pantry keeps full untargeted feed — f84d01b

### Phase 3: Matched feed cards

#### Automated

- [x] 3.1 npm run test:unit still passes — 571025f
- [x] 3.2 npm run lint passes — 571025f
- [x] 3.3 npm run build succeeds — 571025f

#### Manual

- [x] 3.4 Soft sort + all missing labels visible with non-empty pantry — 571025f
- [x] 3.5 Clearing pantry restores title-slug order without missing lists — 571025f

### Phase 4: Smoke + docs

#### Automated

- [x] 4.1 Smoke passes including pantry CRUD + match markers — 8407df3
- [x] 4.2 Lint, unit, build, smoke green in CI-equivalent local run — 8407df3

#### Manual

- [x] 4.3 End-to-end US-02 feel-check + RLS spot-check across users — 8407df3
