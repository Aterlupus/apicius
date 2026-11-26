# Fridge pantry + matched feed (S-04) — Plan Brief

> Full plan: `context/changes/fridge-pantry-filter/plan.md`

## What & Why

Authenticated cooks should manage what’s in the fridge and see which catalog recipes fit — fewer ingredients left to buy ranks higher, and each feed card lists what’s missing. This closes US-02 / FR-008–009 and supplies domain-native CRUD + a match rule for Builder without inventing bolted-on lists.

## Starting Point

M-1 shipped gated `/feed` + graph detail with `deriveInventories`. Feed lists summaries only (no ingredients). Mutations exist only for auth (form POST + Zod). Owner RLS exists on `profiles` (no DELETE). Soft match UX and pantry-on-feed were decided in this planning session.

## Desired End State

On `/feed`, the user CRUD-manages unique pantry labels and, when the pantry is non-empty, sees recipes soft-sorted by missing count → coverage % → title/slug, with all missing labels on each card. Empty pantry = today’s untargeted feed. Unit + smoke cover the rule and the wire.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Match UX | Soft sort + list all missing on card | Premia fewer “to buy”; explain rank without hiding catalog |
| Pantry model | Label only | Thinnest CRUD that still drives match |
| UI surface | Panel on `/feed` | One US-02 screen |
| Label compare | Trim + case-insensitive | Fewer false misses vs seeds |
| Duplikaty lodówki | Unique per user (normalized) | Clean score; no duplicate Eggs |
| Remis | missingCount → coverage % → title/slug | Deterministic, stable feed |
| Complexity | MEDIUM / 4 phases | Schema+domain → CRUD UI → match UI → smoke/docs |

## Scope

**In scope:**
- `pantry_items` + owner RLS (incl. DELETE)
- Pure normalize/match/sort + unit tests
- Form API CRUD + pantry panel on `/feed`
- Soft-sorted cards with missing labels
- Smoke + test-plan/README touch

**Out of scope:**
- Free-text search, synonyms/ML, quantities
- Separate `/pantry` route
- Seed/graph/auth rewrites; public deploy URL

## Architecture / Approach

```mermaid
flowchart LR
  FeedPage["/feed_SSR"] --> PantrySvc[pantry_CRUD]
  FeedPage --> ListRecipes[listRecipes]
  FeedPage --> IngBatch[ingredient_labels_batch]
  PantrySvc --> PantryItems[(pantry_items_RLS)]
  ListRecipes --> Match[pantry_match_sort]
  IngBatch --> Match
  Match --> Cards[cards_plus_missing]
  Panel[pantry_panel_forms] --> ApiPantry["/api/pantry_*"]
  ApiPantry --> PantrySvc
```

Cookie Supabase client everywhere; pure match helper shared by unit tests and SSR.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Schema + domain | Migration, match helper, unit tests | Unique/normalize mismatch vs UI |
| 2. Pantry CRUD on feed | API + panel | `/api` without session check |
| 3. Matched feed cards | Soft sort + missing lists | N+1 ingredient loads |
| 4. Smoke + docs | HTTP proof + test-plan | Brittle HTML asserts |

**Prerequisites:** M-1 done (auth, feed, graph, seeds); local Supabase  
**Estimated effort:** ~2–3 after-hours sessions across 4 thin phases

## Open Risks & Assumptions

- Seed label spelling must match what users type (no synonyms) — acceptable for MVP.
- Unique index on `lower(trim(label))` assumes Postgres; confirm in migration.
- Small catalog makes batch ingredient fetch enough; revisit if catalog grows a lot.

## Success Criteria (Summary)

- User can CRUD pantry on `/feed` and see soft-ranked cards with missing ingredients.
- Empty pantry restores untargeted feed; detail graph path unchanged.
- Unit + smoke prove match rule and HTTP wire; pantry rows are owner-scoped.
