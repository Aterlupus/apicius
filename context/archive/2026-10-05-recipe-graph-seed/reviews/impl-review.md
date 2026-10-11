<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Recipe-graph seed contract

- **Plan**: context/changes/recipe-graph-seed/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-10-08
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical 3 warnings 2 observations
- **Triage note**: F1–F5 resolved 2026-10-08

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — Primary keys are bigint identity, not uuid PK

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: supabase/migrations/20261005104309_recipe_graph_seed.sql:4-35
- **Detail**: Plan Phase 2 contract specified `id uuid PK default gen_random_uuid()` on recipes/nodes/edges. Implementation uses `bigint generated always as identity` as PK plus a separate unique `uuid` column. DTOs and the read service expose `number` ids. RLS, FKs (including same-recipe composite edge FKs), seed, and derive still satisfy the product intent; the public key model differs from the written plan.
- **Fix A ⭐ Recommended**: Accept bigint+uuid as the contract; add a short plan addendum (or archive note) documenting the intentional deviation so S-02/S-03 do not reintroduce uuid PKs.
  - Strength: Matches shipped schema/services; avoids a costly migration rewrite for a greenfield catalog.
  - Tradeoff: Plan text and DB diverge until documented.
  - Confidence: HIGH — migration comment already states the dual-key intent; types consistently use numbers.
  - Blind spot: Whether external URL/API identity should prefer slug/`uuid` over bigint later.
- **Fix B**: Migrate to uuid PKs as originally planned and update TS types to string ids.
  - Strength: Restores literal plan adherence.
  - Tradeoff: New migration + seed rewrite + type/service churn before any UI ships.
  - Confidence: MEDIUM — doable but high cost for F-01 close-out.
  - Blind spot: Downstream callers of `number` ids if any experimental scripts exist.
- **Decision**: FIXED via Fix A — documented intentional bigint PK + uuid column in plan Critical Implementation Details

### F2 — Phase-4 null-guard fix regressed in Phase 5

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/recipes.ts:101,129-130
- **Detail**: Phase-4 impl review F1 required `(data ?? []).map(...)` (or throw on null). Commit `5216910` (p5) changed `listRecipes` / `loadDetail` back to bare `data.map(...)` / `nodesResult.data.map(...)`. Supabase types still allow `data: null` on a success path, which would throw `TypeError` instead of a clear service error.
- **Fix**: Restore `(data ?? []).map(...)` for list/nodes/edges, or throw a dedicated error when `data == null` after a successful query.
- **Decision**: FIXED — null guards restored via throw-on-null (cast through `| null`); bare `??` trips `@typescript-eslint/no-unnecessary-condition` after `overrideTypes`

### F3 — Unknown node types silently become ingredient

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/recipes.ts:52-54
- **Detail**: `mapNodeType` maps any non-`"stage"` string to `"ingredient"`. DB CHECK currently prevents other values, so this is latent; a service-role/SQL bypass inserting a bad `type` would be rewritten in DTOs instead of failing loudly.
- **Fix**: Throw (or reject the row) when `type` is not `"ingredient" | "stage"`.
- **Decision**: FIXED — mapNodeType throws on unknown type

### F4 — Node/edge sort lacks secondary id tie-break

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/lib/services/recipes.ts:80-81
- **Detail**: Plan Critical Details require sort by ascending `position` then id. `byPosition` compares position only. Unique `(recipe_id, position)` in schema makes ties impossible for seeded data, so behavior is stable today.
- **Fix**: Add `a.position - b.position || a.id - b.id` (or equivalent) for defensive ordering.
- **Decision**: FIXED — byPosition now sorts by position then id

### F5 — Roadmap baseline still claims empty Prisma schema

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: context/foundation/roadmap.md:65
- **Detail**: Baseline line still says “Supabase client + empty Prisma schema; no migrations and no recipe/graph domain tables” after Prisma removal and F-01 schema/seed landed. Status for F-01 is correctly in-progress elsewhere; only this baseline prose is stale.
- **Fix**: Rewrite the Data baseline bullet to reflect Supabase migrations + seed catalog (no Prisma).
- **Decision**: FIXED — Data baseline updated to Supabase migrations/seed + read service; Prisma removed from foundation docs
