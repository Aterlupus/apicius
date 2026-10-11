# Recipe-graph seed contract Implementation Plan

## Overview

Deliver the F-01 foundation: a minimal recipe-as-graph data contract in Supabase Postgres, a seed catalog of 2–3 recipes, TypeScript DTOs, inventory derivation from the graph, and a read service (`listRecipes` / `getRecipeBySlug|Id`) so S-02 and S-03 can consume real content. Remove the unused Prisma scaffold so Supabase SQL is the single schema source of truth. No feed/detail UI in this change.

## Current State Analysis

- Runtime data access is auth-only via `@supabase/ssr` in `src/lib/supabase.ts`; no `.from()` domain queries exist.
- `prisma/schema.prisma` has a Postgres datasource and no models; `@prisma/client` / `prisma` are installed but unused in `src/`. AGENTS.md requires `supabase/migrations/` + RLS for new tables — dual tooling is a process conflict, not a runtime one.
- `supabase/config.toml` enables seed at `./seed.sql`, but `supabase/migrations/` and `supabase/seed.sql` are missing.
- `src/types.ts` does not exist yet (convention only in AGENTS.md). No app unit-test harness (only skill-script tests under `.cursor/skills/`).
- PRD locks vocabulary: ingredient/stage vertices, technique edges; inventories (ingredients with quantities, tools, skills) sit alongside the graph on detail. MVP is seed/catalog only (no UGC). Roadmap F-01 status was `ready` before this plan.

## Desired End State

After this plan:

1. Prisma packages and config files are gone; docs/env examples no longer point implementers at Prisma for domain schema.
2. Tables `recipes`, `recipe_nodes`, `recipe_edges` exist with FK topology (`from_node_id` / `to_node_id`), enums/checks for node types, `position` ordering, and RLS: `SELECT` for `authenticated`, no writes for `anon`/`authenticated`.
3. `supabase/seed.sql` loads 2–3 cookable recipes (including at least one with an intermediate stage and a parallel path) with stable slugs.
4. `src/types.ts` plus a pure `deriveInventories(nodes, edges)` and a recipe read service return summaries for list and full graph + derived inventories for detail.
5. A `node:test` (or equivalent zero-config) unit test covers derivation; manual `supabase db reset` proves migrate+seed+read.

### Key Discoveries:

- Auth client pattern to extend: `src/lib/supabase.ts` (`createServerClient` + cookies).
- Migration convention: `AGENTS.md` — `supabase/migrations/YYYYMMDDHHmmss_short_description.sql` + granular RLS.
- Seed hook already configured: `supabase/config.toml` → `./seed.sql` (file missing today).
- Empty inventories are allowed; quantities live as `amount` + `unit` + optional `note` on ingredient nodes; tools/skills attributes live on edges and are uniqued on derive.
- Catalog access is flat: every authenticated user can read all seed recipes (no per-row ownership).

## What We're NOT Doing

- Feed UI, recipe detail UI, or debug pages (`/dashboard/recipes`, etc.) — deferred to S-02 / S-03.
- REST API routes for recipes (`/api/recipes`).
- FR-008 search/filter; targeted feed ranking; UGC / moderation.
- Runtime graph validation on every `getRecipe*` (FK + seed + unit tests instead).
- Deriving inventories by writing separate inventory tables (derive in process from nodes/edges).
- Keeping or wrapping Prisma for domain access.
- Magic-link / terms work (S-01, parallel stream).

## Implementation Approach

Supabase Postgres is the system of record. The graph is authoritative: nodes (`ingredient` | `stage`) and edges (`technique` with optional `tools[]` / `skills[]`). Inventories are computed in a pure function at read time for detail DTOs. List returns light summaries only. Seed owns content quality; SQL FKs own referential integrity. Application code maps rows → DTOs via the existing SSR Supabase client (cookie session so RLS `authenticated` applies). Introduce a minimal Node test file for derivation only — do not build a full Vitest/Jest stack unless the chosen runner requires it.

## Critical Implementation Details

- **RLS vs Data API grants:** Enabling RLS is not enough; ensure `authenticated` (and only as needed) has `GRANT SELECT` on the new tables so PostgREST can expose them. Prefer `TO authenticated` policies with `USING (true)` for this flat catalog — not `auth.uid() = user_id` (there is no owner column).
- **Ordering:** Topology is `from_node_id` / `to_node_id`. Service responses must sort nodes and edges by ascending `position` (then id) so seed/tests/S-03 see stable arrays.
- **Prisma removal ordering:** Delete Prisma usage from `package.json` and remove schema/config before or in the same phase as documenting Supabase-only migrations, so agents do not regenerate a Prisma client mid-change.
- **Surrogate keys (impl-review F1, accepted):** Tables use `bigint generated always as identity` as the primary key for FKs/joins, plus a separate unique `uuid` column as a stable public identifier. DTOs expose numeric `id`. This intentionally differs from the original Phase 2 wording (`id uuid PK`); do not “fix” S-02/S-03 by switching to uuid PKs without an explicit migration decision.

---

## Phase 1: Remove Prisma scaffold

### Overview

Eliminate the unused Prisma toolchain and clarify env/docs so F-01 and later slices have one schema workflow: Supabase CLI migrations + seed.

### Changes Required:

#### 1. Dependencies and Prisma files

**File**: `package.json`, `package-lock.json`, `prisma/schema.prisma`, `prisma.config.ts`, any empty `prisma/` tree

**Intent**: Remove `@prisma/client` and `prisma` so the repo cannot imply ORM-based domain access.

**Contract**: After `npm install`, neither package remains in dependencies/devDependencies; `prisma/` and `prisma.config.ts` are deleted.

#### 2. Env and documentation cleanup

**File**: `.env.example`, `README.md` (sections that mention Prisma or “no database tables”)

**Intent**: Stop advertising `DATABASE_URL` / `DIRECT_URL` / Prisma as the domain path; document that recipe schema lives in `supabase/migrations/` + `seed.sql`.

**Contract**: `.env.example` retains Supabase auth/runtime keys needed by the app; Prisma-oriented URLs are removed or clearly marked unused only if something else still requires them (prefer remove). README no longer claims auth-only / no migrations once this foundation lands — point to Supabase migrate/seed for local catalog.

### Success Criteria:

#### Automated Verification:

- `npm install` succeeds after dependency removal
- `npm run lint` passes
- No remaining imports of `@prisma/client` or `prisma` under `src/` or project config (grep clean except possible lockfile history)

#### Manual Verification:

- README / `.env.example` read as Supabase-only for schema; a new contributor would not start Prisma for recipes

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before Phase 2.

---

## Phase 2: Schema + RLS

### Overview

Create the minimal relational graph schema and lock it down for authenticated read / seed-only write.

### Changes Required:

#### 1. Migration SQL

**File**: `supabase/migrations/YYYYMMDDHHmmss_recipe_graph_seed.sql` (timestamp at implement time)

**Intent**: Persist recipes and their graphs so feed/detail can read structured content.

**Contract**:
- `recipes`: `id uuid PK default gen_random_uuid()`, `slug text unique not null`, `title text not null`, optional short `description text`, timestamps as needed
- `recipe_nodes`: `id uuid PK`, `recipe_id uuid FK → recipes ON DELETE CASCADE`, `type` in (`ingredient`,`stage`), `label text not null`, `amount numeric null`, `unit text null`, `note text null`, `position int not null`, unique (`recipe_id`,`position`) optional or soft uniqueness via seed discipline
- `recipe_edges`: `id uuid PK`, `recipe_id uuid FK → recipes ON DELETE CASCADE`, `from_node_id uuid FK → recipe_nodes`, `to_node_id uuid FK → recipe_nodes`, technique `label text not null`, `tools text[] not null default '{}'`, `skills text[] not null default '{}'`, `position int not null`
- FKs enforce same-recipe integrity where practical (nodes belong to recipe; edges reference nodes of that recipe — use composite FK or check via trigger/constraint pattern chosen by implementer; minimum: node FKs exist)
- RLS enabled on all three tables; policy `SELECT` `TO authenticated` `USING (true)`; no INSERT/UPDATE/DELETE policies for `anon`/`authenticated`
- `GRANT SELECT` on tables to `authenticated` (and revoke write from client roles as needed)

### Success Criteria:

#### Automated Verification:

- `npx supabase db reset` (or `migration up` against local Supabase) applies the migration without error
- `npm run lint` still passes (no app code required in this phase)

#### Manual Verification:

- In Supabase Studio (local): tables visible; attempting insert as authenticated via client fails or is denied; select as authenticated succeeds once seed exists (may wait until Phase 3 for data)

**Implementation Note**: Pause for manual confirmation before Phase 3.

---

## Phase 3: Seed catalog

### Overview

Populate 2–3 recipes that exercise linear flow, an intermediate stage, and a parallel branch so derivation and later graph UI have non-trivial fixtures.

### Changes Required:

#### 1. Seed SQL

**File**: `supabase/seed.sql`

**Intent**: Provide stable, cookable catalog content referenced by slug for S-02/S-03.

**Contract**: Exactly 2 or 3 recipes; each has ≥1 ingredient node; empty `tools`/`skills` on some edges allowed; at least one recipe includes a `stage` node and parallel edges into a join; slugs kebab-case and stable (e.g. documented in Notes if useful); `position` values define intended display order; amounts/units/notes on ingredients where meaningful.

### Success Criteria:

#### Automated Verification:

- `npx supabase db reset` loads migration + seed without error
- SQL assertion or post-reset query shows recipe count ∈ {2,3} and related nodes/edges > 0

#### Manual Verification:

- Spot-check one recipe’s nodes/edges in Studio match the intended graph (from/to + parallel path)

**Implementation Note**: Pause for manual confirmation before Phase 4.

---

## Phase 4: Types, derivation, and read service

### Overview

Expose a typed read contract: list summaries for the feed; detail with sorted graph plus derived inventories.

### Changes Required:

#### 1. Shared types

**File**: `src/types.ts`

**Intent**: Canonical DTOs for recipes, nodes, edges, summaries, and inventory lists consumed by the service and later UI.

**Contract**: Export types covering `RecipeSummary` (id, slug, title, description), `RecipeNode` (id, type, label, amount, unit, note, position), `RecipeEdge` (id, fromNodeId, toNodeId, label, tools, skills, position), `RecipeDetail` (summary fields + nodes + edges + `ingredients` / `tools` / `skills` derived arrays). Quantities on ingredient inventory entries mirror node amount/unit/note.

#### 2. Inventory derivation

**File**: `src/lib/services/derive-inventories.ts` (or equivalent under `src/lib/services/`)

**Intent**: Single pure function so detail and tests share one derivation rule.

**Contract**: `deriveInventories(nodes, edges) → { ingredients, tools, skills }` where ingredients = ingredient-typed nodes (stable order by `position`); tools/skills = unique strings across edge arrays (stable sort after unique); empty arrays legal; stage nodes do not appear as ingredients.

#### 3. Recipe read service

**File**: `src/lib/services/recipes.ts`

**Intent**: Server-side read API for S-02/S-03 without HTTP routes.

**Contract**:
- `listRecipes(client) → RecipeSummary[]` sorted meaningfully (e.g. title or seed position via recipe table if added — default title/slug ascending is fine)
- `getRecipeBySlug(client, slug) → RecipeDetail | null` and `getRecipeById(client, id) → RecipeDetail | null`
- Detail loads nodes/edges for the recipe, sorts by `position`, runs `deriveInventories`
- Uses Supabase client from caller (SSR cookie client) so RLS applies; no service-role key in this module

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes on new TypeScript
- Typecheck/lint includes new files without errors

#### Manual Verification:

- From a temporary server-side call or REPL against local Supabase with an authenticated session: `listRecipes` returns 2–3 summaries without nodes; `getRecipeBySlug` returns graph + non-empty ingredients for a seeded slug; tools/skills may be empty arrays

**Implementation Note**: Pause for manual confirmation before Phase 5.

---

## Phase 5: Verification (derivation tests + reset smoke)

### Overview

Lock derivation behavior with automated tests and document the manual reset smoke path.

### Changes Required:

#### 1. Unit tests for derivation

**File**: `src/lib/services/derive-inventories.test.ts` (or `*.test.mjs` colocated), plus a minimal `package.json` script e.g. `test:unit` using `node --test` if needed

**Intent**: Protect inventory rules without standing up UI or CI Supabase for F-01.

**Contract**: Fixture with ingredient + stage nodes and edges carrying overlapping tools/skills; asserts ingredient list excludes stages, preserves position order, uniques tools/skills, allows empty arrays.

#### 2. Manual smoke checklist (in plan Progress / Notes only — no new product UI)

**File**: none required (operator runs commands)

**Intent**: Prove migrate + seed + service read path once locally.

**Contract**: Operator runs `npx supabase start` (if needed), `npx supabase db reset`, then exercises list/get with authenticated client.

### Success Criteria:

#### Automated Verification:

- Unit test command for derivation exits 0 (script name as added in this phase)
- `npm run lint` passes

#### Manual Verification:

- After `db reset`, seeded slugs resolve via `getRecipeBySlug` with expected node/edge counts for at least one parallel-path recipe
- Unauthenticated/anon select on recipe tables does not return catalog rows (RLS smoke)

**Implementation Note**: After Phase 5, F-01 is complete pending human sign-off of manual criteria; then `/10x-archive` when appropriate after impl review.

---

## Testing Strategy

### Unit Tests:

- `deriveInventories`: ordering, stage exclusion, tool/skill unique+sort, empty inventories, quantities copied from ingredient nodes

### Integration Tests:

- Not required in F-01 CI; local `supabase db reset` is the integration stand-in

### Manual Testing Steps:

1. Reset local DB; confirm 2–3 recipes in Studio
2. Authenticated read via service: list summaries vs detail payload shapes
3. Confirm anon cannot read catalog rows
4. Spot-check parallel-path recipe topology matches seed intent

## Performance Considerations

With 2–3 small graphs, full-graph fetches are cheap; list still returns summaries only so S-02 stays correct when the catalog grows. No caching layer in F-01.

## Migration Notes

- Greenfield tables — no data migration from prior schema.
- Removing Prisma does not migrate data (none exists).
- Remote Supabase: apply the same migration via project workflow when deploying; seed is for local/reset — production seed strategy can reuse `seed.sql` or a one-off insert (implementer documents which was used).

## References

- Roadmap F-01: `context/foundation/roadmap.md`
- PRD FR-003, FR-004, FR-005–007, Business Logic, Non-Goals: `context/foundation/prd.md`
- Conventions: `AGENTS.md` (Supabase migrations, `src/types.ts`, `src/lib/services/`)
- Supabase SSR client: `src/lib/supabase.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Remove Prisma scaffold

#### Automated

- [x] 1.1 `npm install` succeeds after dependency removal — 03747dc
- [x] 1.2 `npm run lint` passes — 03747dc
- [x] 1.3 No remaining imports of `@prisma/client` or `prisma` under `src/` or project config (grep clean except possible lockfile history) — 03747dc

#### Manual

- [x] 1.4 README / `.env.example` read as Supabase-only for schema; a new contributor would not start Prisma for recipes — 03747dc

### Phase 2: Schema + RLS

#### Automated

- [x] 2.1 `npx supabase db reset` (or `migration up` against local Supabase) applies the migration without error — 4143e2b
- [x] 2.2 `npm run lint` still passes (no app code required in this phase) — 4143e2b

#### Manual

- [x] 2.3 In Supabase Studio (local): tables visible; attempting insert as authenticated via client fails or is denied; select as authenticated succeeds once seed exists (may wait until Phase 3 for data) — 4143e2b

### Phase 3: Seed catalog

#### Automated

- [x] 3.1 `npx supabase db reset` loads migration + seed without error — d88d7f4
- [x] 3.2 SQL assertion or post-reset query shows recipe count ∈ {2,3} and related nodes/edges > 0 — d88d7f4

#### Manual

- [x] 3.3 Spot-check one recipe’s nodes/edges in Studio match the intended graph (from/to + parallel path) — d88d7f4

### Phase 4: Types, derivation, and read service

#### Automated

- [x] 4.1 `npm run lint` passes on new TypeScript — e2f45d6
- [x] 4.2 Typecheck/lint includes new files without errors — e2f45d6

#### Manual

- [x] 4.3 From a temporary server-side call or REPL against local Supabase with an authenticated session: `listRecipes` returns 2–3 summaries without nodes; `getRecipeBySlug` returns graph + non-empty ingredients for a seeded slug; tools/skills may be empty arrays — e2f45d6

### Phase 5: Verification (derivation tests + reset smoke)

#### Automated

- [x] 5.1 Unit test command for derivation exits 0 (script name as added in this phase) — 5216910
- [x] 5.2 `npm run lint` passes — 5216910

#### Manual

- [x] 5.3 After `db reset`, seeded slugs resolve via `getRecipeBySlug` with expected node/edge counts for at least one parallel-path recipe — 5216910
- [x] 5.4 Unauthenticated/anon select on recipe tables does not return catalog rows (RLS smoke) — 5216910
