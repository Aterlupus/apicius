# Untargeted recipe feed (S-02) — Plan Brief

> Full plan: `context/changes/recipe-feed/plan.md`

## What & Why

Authenticated cooks need a simple untargeted recipe feed after magic-link sign-in so they can pick a catalog recipe and continue toward the graph detail (US-01 / FR-003). This slice bridges S-01 entry and S-03 detail without ranking, search, or new data contracts.

## Starting Point

F-01 already exposes `listRecipes` → `RecipeSummary` (title/slug/description, title→slug sort) over RLS. S-01 gates `/dashboard` and lands successful auth on `/`. There is no feed UI; Topbar points at Dashboard.

## Desired End State

A ToS-gated `/feed` lists seed recipes with title + full description, links each card to `/recipes/[slug]` (detail later), and is the post-login landing. Topbar says Feed; `/dashboard` stays as a stub. Empty and error states are distinct. Smoke and README match.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Feed route | `/feed` | Named product surface; leaves `/recipes` for a controlled recipe list later |
| Post-login landing | Redirect to `/feed` | Matches US-01 without an extra click through home |
| List sort | Keep title → slug | Already in `listRecipes`; enough for a 3-item catalog |
| Open recipe | Link `/recipes/[slug]` | Separates feed presentation from recipe resource URLs; S-03 owns the page |
| Nav / dashboard | Topbar → Feed; keep `/dashboard` | Product entry on feed; stub remains for smoke/dev |
| Empty vs error | Separate UI states | User can tell empty catalog from unavailable feed |
| Card content | Title + full description | Matches DTO and short seed blurbs; no images |

## Scope

**In scope:**
- Middleware gate for `/feed`
- Auth callback success → `/feed`
- Topbar Feed link
- SSR feed page over `listRecipes` with empty/error states and detail links
- Smoke + README updates

**Out of scope:**
- `/recipes/[slug]` detail / graph (S-03)
- `/recipes` index or gating that surface
- REST, pagination, images, sort/schema changes
- Search, ranking, favorites, removing `/dashboard`

## Architecture / Approach

```mermaid
flowchart LR
  MagicLink[Magic_link_plus_ToS] --> Callback["/auth/callback"]
  Callback --> Feed["/feed_SSR"]
  Feed --> ListRecipes[listRecipes]
  ListRecipes --> Cards[Title_plus_description]
  Cards --> DetailLink["/recipes/slug_S-03"]
  Middleware[Middleware_PROTECTED_ROUTES] --> Feed
```

Astro SSR page + cookie Supabase client + existing service. No new API routes.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Gate, landing, nav | `/feed` protected; callback + Topbar point at feed | Landing/smoke mismatch if callback half-updated |
| 2. Feed page | List UI, empty/error, `/recipes/[slug]` links | Collapsing empty vs error; overbuilding UI |
| 3. Smoke + docs | Automated path + README | Smoke still expecting `/` after callback |

**Prerequisites:** F-01 and S-01 done; local Supabase with seed for manual/smoke checks  
**Estimated effort:** ~1–2 sessions across 3 thin phases

## Open Risks & Assumptions

- `/recipes/[slug]` 404 until S-03 is acceptable for MVP navigation proof.
- `/recipes` remains public at middleware until a later slice adds that surface (links alone do not require gating now).
- Seed catalog is non-empty in local/dev; empty-state is for misconfigured/empty prod edges.

## Success Criteria (Summary)

- After magic-link + terms, user lands on `/feed` and sees seed recipes.
- Anonymous `/feed` redirects to sign-in; empty vs error are distinguishable.
- Cards link to `/recipes/<slug>`; smoke and README describe the feed landing.
