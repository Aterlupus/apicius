<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Fridge pantry + matched feed (S-04)

- **Plan**: context/changes/fridge-pantry-filter/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-29
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 5 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — Pantry APIs skip terms acceptance gate

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/pantry/add.ts (also update.ts, delete.ts); src/middleware.ts
- **Detail**: Middleware `PROTECTED_ROUTES` requires session + accepted terms for `/feed`. Pantry handlers only `getUser()` — a signed-in user without ToS can still mutate pantry via `/api/pantry/*` while the feed UI stays gated. Anon still fail-closed.
- **Fix A ⭐ Recommended**: Require terms on pantry handlers (reuse the same profile/terms check as gated pages) before mutating.
  - Strength: Aligns API with product gate; closes the half-login mutation path.
  - Tradeoff: Small shared helper + one check per handler (or middleware for `/api/pantry`).
  - Confidence: HIGH — same gate already exists for `/feed`.
  - Blind spot: Exact helper symbol name / import path not re-verified in this review pass.
- **Fix B**: Document as accepted MVP risk (UI-only terms gate for pantry).
  - Strength: No code change; matches “handlers must getUser” plan wording literally.
  - Tradeoff: Leaves a real privilege gap vs feed.
  - Confidence: MEDIUM — product may not care pre-ToS.
  - Blind spot: Whether any client can hit pantry before terms in practice.
- **Decision**: FIXED via Fix A

### F2 — Delete reports success when zero rows affected

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/pantry.ts (~deletePantryItem)
- **Detail**: `delete()` ignores affected row count. Missing id or another user’s id (RLS → 0 rows) still looks like success to the API/JSON client. No cross-user data loss, but false-positive OK.
- **Fix**: After delete, `.select("id")` (or count) and treat 0 rows as failure / 404-style error.
- **Decision**: FIXED

### F3 — Label length only enforced in Zod, not DB

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261126215000_pantry_items.sql
- **Detail**: API Zod caps labels at 1–100 chars; table has no CHECK. Direct authenticated PostgREST writes can bypass with empty/huge labels (same trust model as profiles).
- **Fix**: Add `CHECK (char_length(trim(label)) BETWEEN 1 AND 100)` in a follow-up migration.
- **Decision**: FIXED

### F4 — JS normalize vs Postgres unique index can diverge

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/pantry-match.ts; migration unique index on `lower(trim(label))`
- **Detail**: Match uses `toLocaleLowerCase()`; uniqueness uses Postgres `lower()`. Rare Unicode (e.g. Turkish I) can disagree — known MVP note from Phase 1.
- **Fix A ⭐ Recommended**: Use ASCII/`toLowerCase()` in app to align with Postgres `lower()` for MVP Latin seeds; document assumption.
  - Strength: One identity story for seeds and unique index.
  - Tradeoff: Slightly less locale-aware folding.
  - Confidence: HIGH for current English seed catalog.
  - Blind spot: Future non-Latin labels.
- **Fix B**: Accept ASCII-MVP risk; add a unit note / comment only.
  - Strength: No behavior change now.
  - Tradeoff: Edge-case mismatch remains.
  - Confidence: HIGH that seeds are unaffected.
  - Blind spot: Real user locales later.
- **Decision**: FIXED via Fix A

### F5 — Pantry list failure silently looks like empty fridge

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/feed/index.astro (~listPantry catch)
- **Detail**: `listPantry` errors become `pantryItems = []` with no `pantry_error`, so outages look like an empty fridge + untargeted feed.
- **Fix**: Surface a pantry load error (query flag or ServerError) instead of pretending empty.
- **Decision**: FIXED

### F6 — Stale empty-state copy denies shipped matching

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/pantry/PantryPanel.tsx
- **Detail**: Empty fridge copy still says feed matching “comes in a later step” though Phase 3 match/sort is live.
- **Fix**: Update copy to describe current behavior (add labels → feed ranks / shows missing after reload).
- **Decision**: FIXED

### F7 — Rename UI removed; update API unused

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/pantry/PantryPanel.tsx; src/pages/api/pantry/update.ts
- **Detail**: Plan Phase 2 called for rename + delete; shipped UX is tag chips with X (delete+add). `update.ts` remains auth-gated but unused by UI. Progress 2.3 title still says rename. Intentional product change during implement.
- **Fix A ⭐ Recommended**: Document as plan addendum / accept drift; keep update API for later.
  - Strength: Matches what users validated; no churn.
  - Tradeoff: Plan title vs UI mismatch remains.
  - Confidence: HIGH — user explicitly requested tags/X.
  - Blind spot: None significant.
- **Fix B**: Remove unused `update` route until needed.
  - Strength: Smaller surface.
  - Tradeoff: Loses ready CRUD endpoint.
  - Confidence: MEDIUM.
  - Blind spot: Any external caller (none expected).
- **Decision**: FIXED via Fix A

### F8 — Optional JSON Accept branch beyond plan

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/pages/api/pantry/_shared.ts; add/update/delete handlers
- **Detail**: Plan said form POST + redirect, “No JSON API required”. Implementation added `Accept: application/json` responses plus `_shared.ts` to support island fetch, then reload for SSR rematch. Redirect path still works without JS.
- **Fix**: Accept as intentional EXTRA (document in plan/README one-liner) — no code removal needed.
- **Decision**: FIXED
