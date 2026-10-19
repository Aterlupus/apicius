# Untargeted recipe feed (S-02) Implementation Plan

## Overview

Deliver S-02: an authenticated, ToS-gated, simple untargeted recipe feed at `/feed` that reads the existing catalog via `listRecipes`, lands users there after magic-link + terms success, and lets them open a recipe link toward `/recipes/[slug]` (detail owned by S-03). No ranking, search, REST, or schema changes.

## Current State Analysis

- Recipe list contract exists: `listRecipes` in `src/lib/services/recipes.ts` returns `RecipeSummary[]` (`id`, `slug`, `title`, `description`) ordered by title then slug. Seed provides three recipes. No UI calls the service yet.
- Middleware (`src/middleware.ts`) protects only paths under `/dashboard` (session + `profiles.terms_version`). `/feed` is not gated.
- Auth callback (`src/pages/auth/callback.ts` `persistTermsAndRedirect`) redirects successful sessions to `/`. Topbar links signed-in users to `/dashboard`.
- `/dashboard` remains a protected placeholder used by smoke; there is no feed page and no `/recipes/*` routes.
- F-01 and S-01 are done; roadmap S-02 prerequisites (F-01, S-01) are satisfied. FR-003 and US-01 require feed after sign-in; FR-008 search and targeted ranking are parked.

## Desired End State

After this plan:

1. Signed-in users with accepted terms who hit `/feed` see a list of catalog recipes (title + full description), each linking to `/recipes/[slug]`.
2. Anonymous or terms-incomplete users hitting `/feed` are redirected to sign-in (same pattern as `/dashboard`).
3. Successful magic-link + terms completion redirects to `/feed` (both pending-terms upsert path and already-accepted path).
4. Topbar offers a Feed link to `/feed`; `/dashboard` remains available as a protected stub.
5. Empty catalog and `listRecipes` failures render distinct in-page states (not an unhandled 500).
6. Smoke covers anonymous `/feed` redirect, callback → `/feed`, and signed-in `/feed` 200; README documents `/feed`.

### Key Discoveries:

- List payload and sort already match MVP needs — `src/lib/services/recipes.ts:92-109` (title → slug); do not extend DTO for images/`created_at` in this slice.
- Cookie SSR client must be passed into `listRecipes` so RLS `authenticated` applies — `src/lib/supabase.ts:5-21`; `createClient` may return `null` when env is missing.
- `listRecipes` throws on PostgREST error or null data — feed page must catch and show an error state rather than relying on Astro’s default error page for the happy-path shell.
- Callback success redirects are hardcoded twice in `persistTermsAndRedirect` (`src/pages/auth/callback.ts:33` and `:42`); both must become `/feed`.
- `PROTECTED_ROUTES` uses `startsWith` (`src/middleware.ts:5,19`) — adding `"/feed"` gates `/feed` and any future subpaths under that prefix only; `/recipes` stays ungated until a later slice owns that surface.
- Smoke currently asserts callback → `/` and dashboard 200 (`scripts/smoke.mjs:119-120`); landing change requires smoke updates.

## What We're NOT Doing

- Recipe detail / graph UI (`/recipes/[slug]` page) — S-03; S-02 only emits links (404 until S-03 is fine).
- A controlled `/recipes` index or admin list — reserved for a later slice; do not implement or gate `/recipes` here.
- REST `/api/recipes`, pagination, infinite scroll, images, or `created_at` / `position` ordering changes.
- FR-008 search/filter; targeted / ML ranking; favorites / cooked; UGC.
- Replacing or removing `/dashboard`; changing public home `/` into the feed.
- Schema migrations or seed content changes.

## Implementation Approach

Keep the F-01 read service as the only data path. Add a server-rendered Astro page at `/feed` that builds the cookie Supabase client, calls `listRecipes`, and renders a simple list (Astro component; React island only if interactivity appears — it should not). Gate `/feed` via existing middleware. Point post-auth success and Topbar at `/feed`. Treat empty array and thrown/null-client failures as two explicit UI branches. Update smoke and README so the US-01 path (sign-in → feed) is the verified landing.

## Critical Implementation Details

- **Null client vs thrown list:** If `createClient` returns `null`, do not call `listRecipes`; show the same error-state UI as a failed list (misconfiguration), while middleware still requires a user for `/feed`. Do not redirect to sign-in for null client on an already-gated page in a way that loops — mirror how other authenticated pages behave when supabase is missing (middleware already redirects when `!supabase` on protected routes).
- **Detail links without detail route:** Cards must use `href={`/recipes/${slug}`}` with the recipe’s stable kebab-case `slug`. Do not invent stub detail pages in S-02.
- **Smoke session after callback:** After changing success redirect to `/feed`, the jar still holds the session; subsequent `request("/feed")` must return 200. Keep existing dashboard smoke steps so the `/dashboard` stub remains proven.

---

## Phase 1: Gate, landing, and nav

### Overview

Make `/feed` a protected product entry: middleware gate, post-auth redirect to the feed, Topbar link — before or alongside the page body so anonymous hits never render an open feed shell.

### Changes Required:

#### 1. Middleware protection

**File**: `src/middleware.ts`

**Intent**: Require session + accepted terms for the feed the same way as the dashboard stub.

**Contract**: `PROTECTED_ROUTES` includes `"/feed"` (keep `"/dashboard"`). Prefix match via existing `startsWith` continues to apply.

#### 2. Post-auth landing

**File**: `src/pages/auth/callback.ts`

**Intent**: Close US-01 “sign-in → feed” without an extra click through home.

**Contract**: Both successful redirects in `persistTermsAndRedirect` (after terms upsert, and when profile already has accepted terms) go to `/feed` instead of `/`. Failure paths (signin errors, terms_required, sign-out) unchanged.

#### 3. Topbar Feed link

**File**: `src/components/Topbar.astro`

**Intent**: Give signed-in users a nav path to the feed from public home.

**Contract**: Replace the Dashboard href/label with a Feed link to `/feed` (or add Feed as the primary product link and drop Dashboard from Topbar). `/dashboard` remains reachable by URL for smoke/dev; Topbar does not need to advertise it.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- Grep/`PROTECTED_ROUTES` contains `"/feed"` and still contains `"/dashboard"`

#### Manual Verification:

- Anonymous `GET /feed` redirects to `/auth/signin`
- After magic-link + terms, browser lands on `/feed` (page may still be empty/unimplemented until Phase 2 — redirect target is correct)
- Signed-in Topbar shows Feed → `/feed`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Feed page

### Overview

Render the untargeted catalog on `/feed` from `listRecipes` with distinct empty and error states and cards that link to future recipe detail URLs.

### Changes Required:

#### 1. Feed SSR page

**File**: `src/pages/feed/index.astro` (or `src/pages/feed.astro` if preferred for a single-file route — either must serve `/feed`)

**Intent**: Authenticated SSR surface that lists catalog summaries without REST or client-side fetching.

**Contract**:
- `prerender = false` (dynamic auth + data).
- Build client with `createClient(Astro.request.headers, Astro.cookies)`.
- On success: render one item per `RecipeSummary` with **title**, **full `description`** (show absence gracefully when `null`), and link `href={`/recipes/${slug}`}`.
- On empty array: dedicated empty-state copy (catalog has no recipes) — not the error state.
- On thrown `listRecipes` or unusable client after gate: dedicated error-state copy (feed unavailable) — page still returns a normal document shell, not an unhandled exception page.
- Reuse `Layout` (and Topbar if other pages compose it the same way as home); keep visual language consistent with existing authenticated/marketing chrome without introducing a new design system.

#### 2. Optional thin presentational extract

**File**: e.g. `src/components/RecipeFeed.astro` (only if the page frontmatter becomes noisy)

**Intent**: Keep the route file readable; no React island required for a static list of links.

**Contract**: Props accept `RecipeSummary[]` or explicit empty/error mode; no data fetching inside the child.

### Success Criteria:

#### Automated Verification:

- `npm run lint` passes
- `npm run build` succeeds with the new feed route present

#### Manual Verification:

- Signed-in + terms user sees the three seed recipes (titles + descriptions) on `/feed`
- Each card links to `/recipes/<slug>` (404 until S-03 is acceptable)
- With a forced empty result (temporary stub or empty DB), empty copy appears — not error copy
- With a forced list failure (e.g. brief service throw or invalid client path), error copy appears — not empty copy
- Anonymous still redirected (Phase 1 invariant)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Smoke and documentation

### Overview

Align automated auth-flow smoke and README with feed as the post-login product landing while keeping dashboard protection checks.

### Changes Required:

#### 1. Smoke script

**File**: `scripts/smoke.mjs`

**Intent**: Prove sign-in → feed and that `/feed` is gated like other product routes.

**Contract**:
- Expect magic-link callback success `location` to start with `/feed` (not `/`).
- Add anonymous `GET /feed` → 302 `/auth/signin`.
- Add signed-in `GET /feed` → 200 (after callback).
- Keep dashboard anonymous redirect, signed-in 200, and post-signout redirect steps.
- Update the script’s top-of-file description if it still says landing is home/dashboard only.

#### 2. README auth docs

**File**: `README.md`

**Intent**: Document `/feed` as the gated product feed and post-login landing.

**Contract**: Auth routes table includes `/feed`; manual magic-link steps mention landing on feed (not only home/dashboard); smoke blurb mentions feed. Note that `/dashboard` remains an example protected page.

### Success Criteria:

#### Automated Verification:

- `npm run smoke` passes against a running server with local Supabase (seed present)
- `npm run lint` passes

#### Manual Verification:

- README route table matches implemented `/feed` behavior
- Quick manual pass: anonymous `/feed` → sign-in; complete magic link → `/feed` with recipes visible

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- None required for this slice — no new pure logic; list ordering and DTOs are owned by F-01. Do not add a test harness solely for markup.

### Integration Tests:

- `scripts/smoke.mjs` is the automated auth + gate + landing check (extended in Phase 3).

### Manual Testing Steps:

1. Sign out; open `/feed` → redirected to sign-in.
2. Complete magic link with terms → land on `/feed` with seed recipes.
3. Click a card → navigates to `/recipes/<slug>` (expect 404 until S-03).
4. Confirm Topbar Feed works from `/`.
5. Confirm `/dashboard` still works when visited directly while signed in.

## Performance Considerations

Catalog is three seed rows; a single `listRecipes` SSR fetch meets the PRD “few seconds” NFR. No caching layer. Avoid N+1 or per-card detail fetches — summaries only.

## Migration Notes

No database migrations. Deploy is code-only. After deploy, Auth redirect allow-list is unchanged (callback path unchanged); only the post-callback app redirect target changes to `/feed`.

## References

- Roadmap S-02: `context/foundation/roadmap.md`
- PRD FR-003 / US-01: `context/foundation/prd.md`
- F-01 archive (list contract): `context/archive/2026-10-05-recipe-graph-seed/plan.md`
- S-01 archive (gates, callback `/`): `context/archive/2026-10-11-magic-link-and-terms/plan.md`
- Service: `src/lib/services/recipes.ts`
- Middleware: `src/middleware.ts`
- Callback: `src/pages/auth/callback.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Gate, landing, and nav

#### Automated

- [x] 1.1 `npm run lint` passes — cd5ae47
- [x] 1.2 `PROTECTED_ROUTES` contains `"/feed"` and still contains `"/dashboard"` — cd5ae47

#### Manual

- [x] 1.3 Anonymous `GET /feed` redirects to `/auth/signin` — cd5ae47
- [x] 1.4 After magic-link + terms, browser lands on `/feed` — cd5ae47
- [x] 1.5 Signed-in Topbar shows Feed → `/feed` — cd5ae47

### Phase 2: Feed page

#### Automated

- [x] 2.1 `npm run lint` passes — 1b13a43
- [x] 2.2 `npm run build` succeeds with the new feed route present — 1b13a43

#### Manual

- [x] 2.3 Signed-in + terms user sees the three seed recipes (titles + descriptions) on `/feed` — 1b13a43
- [x] 2.4 Each card links to `/recipes/<slug>` (404 until S-03 is acceptable) — 1b13a43
- [x] 2.5 Empty catalog shows empty copy — not error copy — 1b13a43
- [x] 2.6 List failure shows error copy — not empty copy — 1b13a43
- [x] 2.7 Anonymous still redirected (Phase 1 invariant) — 1b13a43

### Phase 3: Smoke and documentation

#### Automated

- [x] 3.1 `npm run smoke` passes against a running server with local Supabase (seed present) — 2d24cf2
- [x] 3.2 `npm run lint` passes — 2d24cf2

#### Manual

- [x] 3.3 README route table matches implemented `/feed` behavior — 2d24cf2
- [x] 3.4 Quick manual pass: anonymous `/feed` → sign-in; complete magic link → `/feed` with recipes visible — 2d24cf2
