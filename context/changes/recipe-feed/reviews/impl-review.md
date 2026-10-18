<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Untargeted recipe feed (S-02)

- **Plan**: context/changes/recipe-feed/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-10-17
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

### F1 — Middleware ignores profiles select error

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:28-35
- **Detail**: The `profiles` select destructures only `data`, ignoring `error`. A transient Supabase/DB failure yields `profile === null/undefined`, so `hasAcceptedTerms` is false and the user is redirected with `terms_required` — the same UX as genuinely missing terms. Pattern pre-existed for `/dashboard` and now also applies to `/feed` after Phase 1.
- **Fix**: Check `error` from the profiles query; on failure redirect to sign-in with a generic error (or fail closed without the `terms_required` label) rather than treating DB errors as missing terms.
- **Decision**: FIXED

### F2 — Smoke omits post-signout `/feed` gate check

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/smoke.mjs:123-124
- **Detail**: After sign-out, smoke asserts anonymous redirect for `/dashboard` only. Phase 3 contract required keeping dashboard post-signout steps and adding signed-in `/feed` 200 + anonymous `/feed` redirect — both present — but feed after sign-out is not asserted. Parity gap, not a plan miss.
- **Fix**: Add `["feed redirects after signout", () => request("/feed"), { status: 302, location: "/auth/signin" }]` after the dashboard post-signout step.
- **Decision**: FIXED

### F3 — `/recipes/[slug]` links deferred to S-03 (planned)

- **Severity**: 📝 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/components/RecipeFeed.astro (href `/recipes/${slug}`)
- **Detail**: Cards link to recipe detail URLs that 404 until S-03. Plan explicitly allows this and forbids implementing detail/gating `/recipes` in S-02. Reminder only: S-03 must add the page and extend `PROTECTED_ROUTES` (or equivalent) so graph data is not ungated.
- **Fix**: No code change in recipe-feed; carry gate requirement into `recipe-graph-detail` plan.
- **Decision**: FIXED — roadmap S-03 Blockers + follow-ups/review-fixes.md
