<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Recipe-graph seed contract

- **Plan**: context/changes/recipe-graph-seed/plan.md
- **Scope**: Phase 4 of 5
- **Reviewed phases**: 4
- **Date**: 2026-10-05
- **Verdict**: APPROVED
- **Findings**: 0 critical 1 warnings 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — Null `data` after successful Supabase query

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/recipes.ts:96
- **Detail**: After checking `error`, `listRecipes` calls `data.map(...)` (and `loadDetail` maps `nodesResult.data` / `edgesResult.data`) without a null guard. Supabase types allow `data` to be `null` on a success path; that would throw `TypeError` instead of a clear service error.
- **Fix**: Use `(data ?? []).map(...)` for list/nodes/edges, or throw if `data == null`.
- **Decision**: FIXED

### F2 — Caller-supplied client trust boundary

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/recipes.ts:84
- **Detail**: Service accepts any `SupabaseClient`. No service-role usage in this module; RLS via cookie SSR client is the intended authz boundary. A caller that passes a service-role client would bypass RLS for reads.
- **Fix**: Keep call sites on cookie SSR `createClient` only; optional one-line JSDoc on the service exports stating the trust assumption.
- **Decision**: FIXED

### F3 — Unbounded `listRecipes`

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/recipes.ts:84-90
- **Detail**: `listRecipes` has no `.limit()` / pagination. Acceptable for the 2–3 recipe seed catalog; unbounded as the table grows.
- **Fix**: Defer until catalog growth; add limit/pagination in a later slice if needed.
- **Decision**: SKIPPED
