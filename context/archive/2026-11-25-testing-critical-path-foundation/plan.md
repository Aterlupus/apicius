# Critical-path test foundation — Implementation Plan

## Overview

Close test-plan Phase 1 risks #3 (gate/ToS), #4 (derive inventories), #5 (ungated product HTML), and #6 (signed feed catalog) with the cheapest layers that give real signal: extend `scripts/smoke.mjs` for gate/feed HTTP behavior, keep and deepen `node:test` for derive (seed oracle + CI), then document shipped cookbook patterns in `context/foundation/test-plan.md` §6.

## Current State Analysis

- Gate is Astro middleware on `PROTECTED_ROUTES` (`/dashboard`, `/feed`, `/recipes`): anon → `/auth/signin`; signed without accepted terms → `/auth/signin?error=terms_required` without sign-out (`src/middleware.ts`, `src/lib/terms.ts`). Feed/detail pages do not re-check auth/ToS.
- Smoke (`scripts/smoke.mjs`) already asserts anon 302 + Location for `/feed` and `/recipes/scrambled-eggs`, and signed status 200 for feed/detail after magic-link + terms. `request()` returns only `{ status, location }` — no body. Signed `/feed` does not assert catalog markers (anti-pattern for #6). Signed-without-ToS is not covered.
- Callback cannot leave a signed−ToS jar: missing/mismatched `pending_terms_version` signs out. Cheapest signed−ToS path: complete existing happy-path, then service-role delete or stale-update the `profiles` row, then re-hit a protected path.
- Derive inventories are pure (`deriveInventories`); four `node:test` cases exist (order, field copy, unique/sorted tools/skills, empty arrays). Fixtures are not seed-shaped. `npm run test:unit` exists; CI `ci` job does not run it. Vitest is not required for this phase.
- Seeds in `supabase/seed.sql` (e.g. `scrambled-eggs`) have non-empty tools/skills; empty inventory remains a unit-only case.

## Desired End State

- Smoke proves: anon gated paths redirect to sign-in (#5); signed+ToS `/feed` returns 200 with ≥1 `/recipes/` link and without empty/error headings (#6); same session after profile ToS removed redirects with `terms_required` (#3).
- Unit proves seed-shaped inventories match an independent DTO oracle (empty = explicit `[]`); CI runs `test:unit` on PRs (#4).
- Test-plan §6 documents how to add unit and smoke checks; §2/#3/#6 guidance and §4 stack note reflect research corrections (no Vitest mandate).

### Key Discoveries:

- Middleware short-circuit is the HTML gate; RLS does not encode ToS (`src/middleware.ts:19-40`).
- Feed empty/error modes can still be HTTP 200 (`src/components/RecipeFeed.astro:12-28`) — status-only smoke is insufficient for #6.
- Signed−ToS: post-happy-path Admin `profiles` delete or `terms_version` stale update (`research.md`; migration `profiles` NOT NULL columns).
- Seed oracle: hand-transcribe `scrambled-eggs` from `supabase/seed.sql` — do not call `derive`/`uniqueSorted` to build expected lists.

## What We're NOT Doing

- Introducing Vitest or Playwright in this change (Phases 2–3 of the test plan).
- E2E for anon 302 or full US-01 browser flows.
- Asserting redirect response body absence for #5 (status + Location only).
- Thin HTML smoke for inventory UI / `None required` copy.
- Middleware unit tests without a real request (anti-pattern).
- Implementation-mirror oracles (calling derive to produce expected).
- Product feature changes to gate, feed, or derive logic except as required to make tests runnable (tests-only intent).

## Implementation Approach

Order by cost × signal and risk priority: close the known smoke gaps (#6, #3) and keep #5, then strengthen #4 with a seed oracle + CI wire, then update the test-plan cookbook so future contributors copy the shipped patterns.

Each test sub-phase below states: behavior asserted, regression caught, research source, edge/error/boundary, anti-pattern avoided.

## Phase 1: Smoke harness — body + signed−ToS

### Overview

Extend the smoke HTTP harness so signed `/feed` proves a catalog (not merely 200), and so a signed session without accepted ToS is denied with `terms_required`. Leave anon denial as status + Location (already present).

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #6 | After signed+ToS session, `GET /feed` is 200, body contains ≥1 `href` to `/recipes/`, and does not contain the empty/error headings | Empty or error feed still returning 200 | `research.md` Feed after sign-in; `smoke.mjs:126`; `RecipeFeed.astro:14,23` | Boundary: 200 + “No recipes yet” / “Feed unavailable” must fail the step | Status-200-only |
| #3 | After catalog asserts, same jar with ToS stripped: protected `GET /feed` → 302 with Location starting `/auth/signin?error=terms_required` | Cookie/session treated as full product access | `research.md` Gate and ToS; `middleware.ts:28-39` | Edge: profile row deleted or `terms_version` ≠ `"1"` while session cookies remain | Unit-only middleware; “cookie = full access” |
| #5 | Anon `GET /feed` and `GET /recipes/scrambled-eggs` → 302 + Location `/auth/signin` (keep existing steps) | Ungated product path without session | `research.md` Unauthorized product surface; `smoke.mjs:108-113` | Boundary: Location prefix match as today; no body read | E2E-only-for-302; relying on RLS alone for HTML |

### Changes Required:

#### 1. Smoke request helper and feed body step

**File**: `scripts/smoke.mjs`

**Intent**: Allow selected steps to read response text so signed `/feed` can assert catalog markers and reject empty/error headings, closing the #6 gap without Playwright.

**Contract**: Extend `request()` (or a sibling) so callers can obtain response body text when needed while preserving `{ status, location }` and cookie-jar behavior. Replace or augment the signed “feed renders” step so expected outcome includes: status `200`; body matches at least one `/recipes/` link (e.g. `href="/recipes/` or equivalent); body must not include the exact headings `Feed unavailable` and `No recipes yet`. Keep redirect steps on status + Location only.

#### 2. Signed-without-ToS smoke step

**File**: `scripts/smoke.mjs`

**Intent**: Prove middleware ToS denial for a still-authenticated jar after product catalog asserts, without inventing a second auth path through callback (callback signs out when pending terms are missing).

**Contract**: After signed+ToS feed/detail (and feed body) asserts succeed, use the existing Admin client to remove or stale the user’s `profiles` row (`delete` by `user_id`, or update `terms_version` to a non-`"1"` value — columns are NOT NULL). Resolve `user_id` from `generateLink` user data or Admin lookup by the smoke email. Then `GET /feed` with the same jar must yield status `302` and Location starting with `/auth/signin?error=terms_required`. Sequence this before sign-out so later anon steps stay valid. Do not rely on skipping `pending_terms_version` at callback to produce this jar.

### Success Criteria:

#### Automated Verification:

- `BASE_URL=… npm run smoke` passes with: anon feed/detail 302 + Location `/auth/signin`; signed feed 200 + body catalog markers and no empty/error headings; post-profile-strip feed 302 + `terms_required`; existing detail/dashboard/signout steps still pass
- No new Playwright or Vitest dependency added in this phase

#### Manual Verification:

- Skim smoke console: new #6/#3 steps show PASS with expected status/Location (and no false PASS on a deliberately empty feed if locally reproducible)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before proceeding to the next phase.

---

## Phase 2: Derive seed-oracle + CI unit

### Overview

Prove inventories for a seed-shaped graph match an independent DTO oracle (empty remains explicit `[]`), and make `npm run test:unit` required in CI.

### Behavior asserted / regression / grounding

| Risk | Behavior asserted | Regression caught | Research source | Edge / error / boundary | Anti-pattern avoided |
|------|-------------------|-------------------|-----------------|-------------------------|----------------------|
| #4 | `deriveInventories` on hand-transcribed `scrambled-eggs` nodes/edges yields expected ingredients (by position), tools, and skills lists | Seed/catalog drift vs derive contract; silent empty inventories for non-empty graphs | `research.md` Inventories / derive; `derive-inventories.test.ts`; `supabase/seed.sql` scrambled-eggs | Edge: empty arrays remain asserted as `[]` (existing test); tools/skills unique + localeCompare sort expected as literals | Implementation mirror; treating UI list as derive proof; Vitest migration |

### Changes Required:

#### 1. Seed-shaped derive unit oracle

**File**: `src/lib/services/derive-inventories.test.ts` (and optional colocated fixture module if clarity requires)

**Intent**: Add an independent oracle for catalog fidelity using `scrambled-eggs` graph shape from seed SQL, without calling `deriveInventories` or `uniqueSorted` to build expected values.

**Contract**: Hand-transcribe ingredient nodes and edges (synthetic ids OK; assert labels/amounts/units/notes/positions and tools/skills). Expected tools/skills are explicit sorted literal arrays matching seed unions (e.g. tools including bowl, whisk, nonstick pan, spatula, plate; skills scramble, whisk). Keep existing empty-array test as the explicit-none case. Runner remains `node:test` via `npm run test:unit` — no Vitest.

#### 2. Wire unit into CI

**File**: `.github/workflows/ci.yml`

**Intent**: Prevent derive regressions from merging without running the unit suite already scripted in package.json.

**Contract**: In the `ci` job, after install/sync (and with other lint/check steps), run `npm run test:unit`. Do not add a second job unless needed for isolation; smoke job stays responsible for HTTP smoke only.

### Success Criteria:

#### Automated Verification:

- `npm run test:unit` passes, including new seed-oracle case and existing empty/`[]` case
- CI workflow file includes `npm run test:unit` on the `ci` job path
- No `vitest` dependency or `vitest.config` introduced

#### Manual Verification:

- Confirm expected tools/skills literals in the new test match a fresh read of `supabase/seed.sql` scrambled-eggs edges (spot-check, no derive call)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation before proceeding to the next phase.

---

## Phase 3: Test-plan cookbook + guidance sync

### Overview

Document the patterns this rollout shipped in test-plan §6, and apply research carry-forward corrections to §2 Risk Response Guidance (#3, #6) and §4 stack (Vitest not mandatory for Phase 1). Mark Phase 1 rollout status complete when Progress is done (orchestrator/implement may set §3 Status; this phase writes the cookbook content and guidance sync).

### Changes Required:

#### 1. Cookbook §6.1 unit pattern

**File**: `context/foundation/test-plan.md`

**Intent**: Replace §6.1 TBD with the derive/seed-oracle + empty=`[]` + `node:test` / `npm run test:unit` pattern so contributors do not invent Vitest or mirror derive.

**Contract**: Section `### 6.1 Adding a unit test` describes: when to add (inventory/DTO logic); runner (`node:test`, `npm run test:unit`); oracle rules (hand literals from seed/fixtures; empty = explicit none; never call SUT to build expected); CI expectation.

#### 2. Cookbook §6.2 / §6.4 smoke patterns

**File**: `context/foundation/test-plan.md`

**Intent**: Replace §6.2 TBD and flesh §6.4 with gate/feed smoke patterns for #3/#5/#6.

**Contract**: Document: entry point `npm run smoke` / `scripts/smoke.mjs`; anon = 302 + Location (no e2e, no body required for #5); signed+ToS feed = 200 + body catalog markers / not empty-error headings; signed−ToS = profile strip + `terms_required`; prefer smoke over e2e for new gated pages unless browser session UX is required. Add a short `### 6.5` note that Phase 1 shipped these patterns (date 2026-11-25 or implement day).

#### 3. Guidance + stack corrections from research

**File**: `context/foundation/test-plan.md`

**Intent**: Align frozen strategy text with verified gaps so future rollouts do not treat status-only feed smoke or Vitest as done.

**Contract**: Update Risk Response Guidance rows for #3 and #6 to note signed−ToS must be automated and feed proof requires body/catalog (not status alone). Update §4 unit row: keep `node:test`; state Vitest is optional DX, not required to close Phase 1 risks. Update §3 Phase 1 Status toward `planned`/`implementing`/`complete` only as appropriate when this change’s Progress completes — do not set `complete` until Progress is fully checked. Refresh §8 ledger dates if §2/§4 text changes. Do not add file:line anchors into §2 Source column.

### Success Criteria:

#### Automated Verification:

- `context/foundation/test-plan.md` §6.1 and §6.2 no longer read “TBD — see §3 Phase 1” for the shipped patterns
- §4 does not mandate Vitest for Phase 1 closure
- §2 Risk Response Guidance for #3 and #6 mentions signed−ToS automation and feed body/catalog respectively

#### Manual Verification:

- Read §6 as a new contributor: unit and smoke recipes are actionable without opening research.md
- Confirm no file:line anchors were added to §2 Source column

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation. Downstream continuation: `/10x-implement` next pending Progress phase, then return to test-plan handoff when Phase 1 Progress is fully `[x]`.

---

## Testing Strategy

### Unit Tests:

- Seed-shaped `scrambled-eggs` oracle for ingredients/tools/skills
- Preserve empty inventory → `[]` / explicit none
- Runner: `node:test` only

### Integration Tests:

- Smoke HTTP: anon gate, signed feed body, signed−ToS `terms_required`, existing auth happy path / signout

### Manual Testing Steps:

1. Review smoke PASS lines for new #6 and #3 steps
2. Spot-check seed oracle literals against `supabase/seed.sql`
3. Skim §6 cookbook for clarity

## Performance Considerations

Smoke remains a single preview + local Supabase path; body reads only on steps that need them. Unit suite stays a single-file `node:test` run.

## Migration Notes

No database schema migrations. Smoke may mutate a throwaway smoke user’s `profiles` row via service role during the run (CI local Supabase); no production data.

## References

- Related research: `context/changes/testing-critical-path-foundation/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risks #3–#6, §3 Phase 1, §4–§6)
- Anchors: `src/middleware.ts`, `src/lib/terms.ts`, `scripts/smoke.mjs`, `src/lib/services/derive-inventories.test.ts`, `src/components/RecipeFeed.astro`, `.github/workflows/ci.yml`, `supabase/seed.sql`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Smoke harness — body + signed−ToS

#### Automated

- [x] 1.1 BASE_URL smoke passes with anon gate, signed feed body catalog, terms_required after profile strip, and existing auth steps — 682e6a8
- [x] 1.2 No Playwright or Vitest dependency added in Phase 1 — 682e6a8

#### Manual

- [x] 1.3 Smoke console shows PASS for new #6 and #3 steps with expected status/Location — 682e6a8

### Phase 2: Derive seed-oracle + CI unit

#### Automated

- [x] 2.1 npm run test:unit passes including seed-oracle and empty [] cases — 32eae70
- [x] 2.2 CI ci job runs npm run test:unit — 32eae70
- [x] 2.3 No vitest dependency or vitest.config introduced — 32eae70

#### Manual

- [x] 2.4 Seed oracle literals spot-checked against supabase/seed.sql scrambled-eggs — 32eae70

### Phase 3: Test-plan cookbook + guidance sync

#### Automated

- [x] 3.1 test-plan §6.1 and §6.2 document shipped unit and smoke patterns (no Phase 1 TBD) — 676b22c
- [x] 3.2 §4 does not mandate Vitest for Phase 1 closure — 676b22c
- [x] 3.3 §2 Risk Response Guidance for #3 and #6 reflects signed−ToS and feed body/catalog — 676b22c

#### Manual

- [x] 3.4 §6 cookbook is actionable for a new contributor without research.md — 676b22c
- [x] 3.5 §2 Source column has no new file:line anchors — 676b22c
