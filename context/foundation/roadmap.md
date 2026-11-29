---
project: Apicius
version: 2
status: draft
created: 2026-10-05
updated: 2026-11-29
prd_version: 2
main_goal: market-feedback
top_blocker: time
milestone_id: fridge-to-matching-feed
milestone_seq: 2
milestone_status: open
---



# Roadmap: Apicius

> Derived from `context/foundation/prd.md` (v2) + codebase baseline after M-1.
> Edit-in-place; archive when superseded.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-2: Fridge to matching feed** — Status: open

- **Intent:** Prove that an authenticated cook can maintain a personal pantry (“what’s in the fridge”) and use it to filter or rank the recipe feed by ingredient match — then still open a recipe as a readable graph.
- **Source materials:** `context/foundation/prd.md` (v2)
- **Done when:** every F-NN and S-NN below for this milestone is `done`.
- **Scope anchors:** US-02; FR-008, FR-009 (builds on US-01 path from M-1).

## Vision recap

A home cook hits workflow friction when a recipe is a wall of text: they reconstruct steps mid-cook, miss required tools, and cannot judge readiness before starting. Apicius represents a recipe as a graph — ingredient/stage vertices joined by technique edges — and surfaces ingredients, culinary tools, and required skills alongside that plan. M-1 shipped the graph foundation for a small authenticated audience. M-2 adds the supporting pain from the vision: match recipes to what is already in the fridge, via a personal pantry and a simple feed-level coverage signal — not ML ranking or free-text catalog search.

## North star

**S-04: User can manage a pantry and see the feed matched to what they have** — Completing this slice closes US-02 (pantry CRUD → matched feed → open graph) and is the validation milestone for M-2: the smallest end-to-end proof that “what’s in the fridge” drives a useful cook decision on top of the existing catalog.

> Here "north star" means the smallest end-to-end slice whose successful delivery would prove the core product hypothesis for this milestone — placed as early as Prerequisites allow because everything else only matters if this works.

## At a glance

| ID    | Change ID              | Outcome (user can …)                                                                 | Prerequisites | PRD refs                         | Status   |
| ----- | ---------------------- | ------------------------------------------------------------------------------------ | ------------- | -------------------------------- | -------- |
| S-04  | fridge-pantry-filter   | manage personal pantry items and see the feed filtered/ranked by pantry match      | M-1 (S-03)    | US-02, FR-008, FR-009            | done |

## Streams

Navigation aid — groups items that share a Prerequisites chain. Canonical ordering still lives in the dependency graph below; this table is the proposed reading order across parallel tracks.

| Stream | Theme                         | Chain                         | Note                                                                 |
| ------ | ----------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| C      | Pantry → matched feed         | `S-04`                        | Single vertical slice on top of M-1 catalog + auth; keep thin.       |

## Baseline

What's already in place after M-1 (as of `2026-11-26`). Foundations below assume these are present and do NOT re-scaffold them.

- **Frontend:** present — Astro SSR + React islands + Tailwind 4 + shadcn; feed + recipe graph detail shipped
- **Backend / API:** present — Astro server output + Cloudflare adapter; middleware + auth API routes; recipe read service
- **Data:** present — Supabase migrations/seed for recipe graph (`recipes`, `recipe_nodes`, `recipe_edges`); `profiles` + terms; authenticated SELECT RLS on catalog
- **Auth:** present — magic-link + ToS gate; cookie sessions; `PROTECTED_ROUTES` for `/feed`, `/recipes`, `/dashboard`
- **Business logic:** present — `deriveInventories` from graph nodes/edges
- **Tests:** present — unit for derive; smoke for auth/gate/feed/graph; CI runs lint, unit, build, smoke
- **Deploy / infra:** partial — `wrangler.jsonc` + CI; no confirmed public production URL in-repo
- **Observability:** partial — Cloudflare Workers observability in `wrangler.jsonc`; no app-level error tracking

## Slices

### S-04: Fridge pantry + matched feed

- **Outcome:** authenticated user can create, read, update, and delete personal pantry items and see the recipe feed filtered or ranked by how well each recipe’s ingredients match that pantry (empty pantry → untargeted feed as in M-1).
- **Change ID:** fridge-pantry-filter
- **PRD refs:** US-02, FR-008, FR-009
- **Prerequisites:** M-1 complete (S-01…S-03, F-01)
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - Exact match UX: hard filter vs coverage score sort vs both? — Owner: user via `/10x-frame` or plan interview. Block: no (either proves the hypothesis).
- **Risk:** Scope creep into synonym graphs, quantities, or free-text search would burn the after-hours budget; keep labels simple and deterministic. Also the load-bearing Builder gap: pantry must be real user-owned CRUD + a domain match rule, not a bolted-on list.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID            | Suggested issue title                                      | Ready for `/10x-plan` | Notes                                      |
| ---------- | -------------------- | ---------------------------------------------------------- | --------------------- | ------------------------------------------ |
| S-04       | fridge-pantry-filter | Personal pantry CRUD + feed match by ingredients           | after `/10x-new`      | Start: `/10x-new fridge-pantry-filter …`   |

## Open Roadmap Questions

1. **What should an unauthenticated user see when hitting a gated route — a public landing page or an immediate redirect into magic-link sign-in?** — Owner: user. Block: no (MVP can ship with either; pick before implementation of ungated surfaces).
2. **Pantry match UX for S-04 — hard filter, coverage sort, or both?** — Owner: user. Block: no (resolve in `/10x-frame` or `/10x-plan` interview).

## Parked

- **Free-text catalog search by arbitrary ingredient or technique** — Why parked: Non-Goal in PRD v2; pantry match (FR-008/009) covers the “what I have” path; technique string search stays deferred.
- **Social / progress features (brag posts, comments, photos)** — Why parked: PRD §Non-Goals; deferred until scale makes them meaningful.
- **User-generated recipes and moderation** — Why parked: PRD §Non-Goals; seed/catalog content only for MVP.
- **Full auth set (email+password, OAuth)** — Why parked: PRD §Non-Goals; magic link only in MVP.
- **Targeted / ML feed ranking or synonym/ontology matching** — Why parked: PRD §Non-Goals; keep pantry match deterministic.
- **Ambition / skill-progression product tracks** — Why parked: PRD §Non-Goals; graph foundation first.
- **Favorites and “cooked” status** — Why parked: PRD §Non-Goals; out of first ship.
- **Offline-first** — Why parked: PRD §Non-Goals; not a quality target for MVP.
- **Public production URL / Cloudflare deploy wiring** — Why parked: optional Builder nice-to-have; not required to prove US-02. Revisit after S-04 if Demo Day needs a live link.

## Milestone History

- **M-1: First cookable recipe path** — closed 2026-11-26. Intent: magic-link → feed → readable graph with inventories (US-01). Done: F-01, S-01, S-02, S-03.

## Done

- **S-04: authenticated user can create, read, update, and delete personal pantry items and see the recipe feed filtered or ranked by how well each recipe’s ingredients match that pantry (empty pantry → untargeted feed as in M-1).** — Archived 2026-11-29 → `context/archive/2026-11-26-fridge-pantry-filter/`. Lesson: —.
- **F-01: (foundation) a minimal recipe-as-graph data contract and seed catalog exist so the feed and recipe detail can read real content end-to-end.** — Archived 2026-10-11 → `context/archive/2026-10-05-recipe-graph-seed/`. Lesson: —.
- **S-01: user can register or sign in via magic link and accept the terms of service before accessing gated product flows.** — Archived 2026-10-17 → `context/archive/2026-10-11-magic-link-and-terms/`. Lesson: —.
- **S-02: authenticated user can view a simple untargeted feed of recipes and open one.** — Archived 2026-10-19 → `context/archive/2026-10-17-recipe-feed/`. Lesson: —.
- **S-03: user can open a recipe and see it as a readable graph (ingredient/stage vertices, technique edges) with exposed ingredients, culinary tools, and required skills/techniques.** — Archived 2026-10-21 → `context/archive/2026-10-20-recipe-graph-detail/`. Lesson: —.
