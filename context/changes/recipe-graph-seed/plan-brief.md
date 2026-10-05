# Recipe-graph seed contract — Plan Brief

> Full plan: `context/changes/recipe-graph-seed/plan.md`

## What & Why

F-01 builds the minimal recipe-as-graph data contract and a small seed catalog so the feed and recipe-detail slices can read real content end-to-end. Without structured nodes/edges and inventories, S-02/S-03 cannot prove the core “cook from a graph” hypothesis.

## Starting Point

The app already has Astro SSR + Supabase auth cookies, but no domain tables, no `src/types.ts`, and an unused Prisma scaffold beside AGENTS guidance that says new schema goes in `supabase/migrations/` with RLS.

## Desired End State

Postgres holds recipes with ingredient/stage nodes and technique edges (`from`/`to` + `position`). A seed of 2–3 recipes loads on `db reset`. App code exposes typed `listRecipes` (summaries) and `getRecipeBySlug|Id` (graph + derived ingredients/tools/skills). Prisma is removed.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Graph vs inventories | Graph is SoT; derive lists at read | Avoid dual-maintained inventory tables for seed MVP |
| Node/edge model | Nodes = ingredient\|stage; edges = technique + tools[]/skills[]; quantities on ingredient nodes | Matches PRD vocabulary; derivation is map/unique |
| Schema toolchain | Supabase SQL migrations + seed; remove Prisma in F-01 | One DDL path; matches AGENTS and existing SSR client |
| App read surface | Types + service only (no UI, no REST) | Foundation for S-02/S-03 without scope bleed |
| List vs detail payload | Summaries in list; full graph + derived on get | Feed does not need graphs; stays correct as catalog grows |
| Seed size | 2–3 recipes incl. stage + parallel path | Enough to exercise contract without content burden |
| RLS | `authenticated` SELECT; no client writes | Seed-only catalog; flat multi-user read |
| Empty tools/skills | Allowed (`[]`) | Simple dishes need not invent fake skills |
| Identity | UUID PK + unique `slug` | Stable URLs later without ugly ids |
| Quantity fields | `amount` + `unit` + optional `note` | Structured enough for lists; no unit dictionary yet |
| Ordering | `from`/`to` topology + explicit `position` | Connectivity + deterministic DTO/test order |
| Validation | SQL FKs + derivation unit tests; no per-request graph validate | Controlled seed; keep runtime thin |
| Testing | `node:test` (or equiv.) on derive + manual `db reset` | No app test harness today; avoid heavy CI Supabase in F-01 |

## Scope

**In scope:** Prisma removal; migrations + RLS + grants; seed.sql; types; `deriveInventories`; recipe read service; derivation unit tests; local reset smoke.

**Out of scope:** Feed/detail UI; REST API; FR-008 search; UGC/editing; magic-link/terms (S-01); per-request domain validation; inventory persistence tables.

## Architecture / Approach

```mermaid
flowchart LR
  seed[seed.sql] --> db[(Supabase Postgres)]
  mig[migrations + RLS] --> db
  svc[recipes service] --> db
  derive[deriveInventories] --> detail[RecipeDetail DTO]
  svc --> list[RecipeSummary list]
  svc --> derive
```

Authenticated SSR Supabase client reads tables under RLS. Detail path sorts by `position` then derives inventories in process.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Remove Prisma | Clean Supabase-only toolchain signal | Missed doc/env leftovers confuse agents |
| 2. Schema + RLS | Tables, FKs, authenticated read | Grants/Data API vs RLS misconfig blocks reads |
| 3. Seed catalog | 2–3 real graphs | Seed inconsistent with from/to or positions |
| 4. Types + service | list/get contract for S-02/S-03 | Wrong DTO shape forces UI rework |
| 5. Verification | Unit tests + reset smoke | Skipping manual RLS check ships open/closed tables wrong |

**Prerequisites:** Local Supabase (Docker) available; existing auth env (`SUPABASE_URL` / `SUPABASE_KEY`).
**Estimated effort:** ~1–2 focused sessions across 5 phases.

## Open Risks & Assumptions

- Flat `USING (true)` for authenticated catalog is intentional for MVP; revisit if private recipes appear later.
- Same-recipe edge/node integrity beyond basic FKs may need a composite FK or careful seed discipline — implementer picks the lightest correct constraint.
- Production seed application is not automated in CI for F-01; remote projects need an explicit apply step when deploying.

## Success Criteria (Summary)

- `supabase db reset` yields 2–3 seeded recipes with readable graphs.
- Authenticated service list/detail matches the agreed DTO split; inventories match derivation rules.
- Prisma is gone; anon cannot read catalog rows.
