---
project: Apicius
version: 1
status: draft
created: 2026-10-05
updated: 2026-10-21
prd_version: 1
main_goal: market-feedback
top_blocker: time
milestone_id: first-cookable-recipe-path
milestone_seq: 1
milestone_status: open
---


# Roadmap: Apicius

> Derived from `context/foundation/prd.md` (v1) + auto-researched codebase baseline.
> Edit-in-place; archive when superseded.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-1: First cookable recipe path** — Status: open

- **Intent:** Prove that an authenticated cook can go from magic-link sign-in through a simple feed to a recipe presented as a readable graph with ingredients, tools, and skills — enough to cook from without reconstructing the plan from prose.
- **Source materials:** `context/foundation/prd.md` (v1)
- **Done when:** every F-NN and S-NN below is `done`.
- **Scope anchors:** US-01; FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007.

## Vision recap

A home cook hits workflow friction when a recipe is a wall of text: they reconstruct steps mid-cook, miss required tools, and cannot judge readiness before starting. Apicius represents a recipe as a graph — ingredient/stage vertices joined by technique edges — and surfaces ingredients, culinary tools, and required skills alongside that plan. MVP ships this graph foundation for a small authenticated audience; skill pathways and social features stay out of first ship.

## North star

**S-03: User can open a recipe and see it as a readable graph with ingredients, tools, and skills** — Completing this slice closes the full US-01 path (magic link → terms → feed → graph) and is the validation milestone: the smallest end-to-end proof that the core product hypothesis works.

> Here "north star" means the smallest end-to-end slice whose successful delivery would prove the core product hypothesis — placed as early as Prerequisites allow because everything else only matters if this works.

## At a glance

| ID    | Change ID              | Outcome (user can …)                                                                 | Prerequisites | PRD refs                         | Status   |
| ----- | ---------------------- | ------------------------------------------------------------------------------------ | ------------- | -------------------------------- | -------- |
| F-01  | recipe-graph-seed      | (foundation) minimal recipe-graph data contract + seed catalog readable by the app   | —             | FR-003, FR-004, Business Logic   | done |
| S-01  | magic-link-and-terms   | user can sign in via magic link and accept terms before accessing the product        | —             | US-01, FR-001, FR-002            | done |
| S-02  | recipe-feed            | authenticated user can view a simple untargeted feed of recipes                      | F-01, S-01    | US-01, FR-003                    | done |
| S-03  | recipe-graph-detail    | user can open a recipe and see a readable graph plus ingredients, tools, and skills  | S-02, F-01    | US-01, FR-004, FR-005, FR-006, FR-007 | done |

## Streams

Navigation aid — groups items that share a Prerequisites chain. Canonical ordering still lives in the dependency graph below; this table is the proposed reading order across parallel tracks.

| Stream | Theme                         | Chain                         | Note                                                                 |
| ------ | ----------------------------- | ----------------------------- | -------------------------------------------------------------------- |
| A      | Gated entry                   | `S-01`                        | Magic-link + terms; runs in parallel with F-01 under time pressure. |
| B      | Catalog → feed → graph proof  | `F-01` → `S-02` → `S-03`      | Joins Stream A at `S-02`; S-03 is the north star closing US-01.     |

## Baseline

What's already in place in the codebase as of `2026-10-05` (auto-researched + user-confirmed).
Foundations below assume these are present and do NOT re-scaffold them.

- **Frontend:** present — Astro SSR + React islands + Tailwind 4 + shadcn (`astro.config.mjs`, `package.json`; UI surface still thin)
- **Backend / API:** present — Astro server output + Cloudflare adapter; middleware + auth API routes (`src/middleware.ts`, `src/pages/api/auth/*`)
- **Data:** present — Supabase client + migrations/seed for recipe graph (`recipes`, `recipe_nodes`, `recipe_edges`); typed read service in `src/lib/services/`
- **Auth:** present — Supabase SSR cookie sessions + route protection; currently email+password, not magic link
- **Deploy / infra:** partial — `wrangler.jsonc` + CI lint/build (`.github/workflows/ci.yml`); no repo-local Docker/IaC
- **Observability:** partial — Cloudflare Workers observability in `wrangler.jsonc`; no app-level logging / error tracking / metrics

## Foundations

### F-01: Recipe-graph seed contract

- **Outcome:** (foundation) a minimal recipe-as-graph data contract and seed catalog exist so the feed and recipe detail can read real content end-to-end.
- **Change ID:** recipe-graph-seed
- **PRD refs:** FR-003, FR-004, Business Logic
- **Unlocks:** S-02, S-03
- **Prerequisites:** —
- **Parallel with:** S-01
- **Blockers:** —
- **Unknowns:**
  - How should ingredient/stage vertices and technique edges be stored so inventories (quantities, tools, skills) can be derived or attached without burying them in prose? — Owner: user. Block: no.
- **Risk:** Sequenced first because feed and graph detail cannot be verified without catalog content; keeping the contract minimal avoids building a full data platform before any cook-facing proof.
- **Status:** done

## Slices

### S-01: Magic link and terms

- **Outcome:** user can register or sign in via magic link and accept the terms of service before accessing gated product flows.
- **Change ID:** magic-link-and-terms
- **PRD refs:** US-01, FR-001, FR-002
- **Prerequisites:** —
- **Parallel with:** F-01
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Auth scaffold already exists (password paths); this slice adapts it to magic link + ToS rather than re-scaffolding — early so the full US-01 path can start.
- **Status:** done

### S-02: Untargeted recipe feed

- **Outcome:** authenticated user can view a simple untargeted feed of recipes and open one.
- **Change ID:** recipe-feed
- **PRD refs:** US-01, FR-003
- **Prerequisites:** F-01, S-01
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Kept deliberately thin (untargeted, few-second load) so it bridges entry to the graph proof without burning the time budget on ranking.
- **Status:** done

### S-03: Recipe as readable graph with inventories

- **Outcome:** user can open a recipe and see it as a readable graph (ingredient/stage vertices, technique edges) with exposed ingredients (quantities), culinary tools, and required skills/techniques.
- **Change ID:** recipe-graph-detail
- **PRD refs:** US-01, FR-004, FR-005, FR-006, FR-007
- **Prerequisites:** S-02, F-01
- **Parallel with:** —
- **Blockers:** Gate `/recipes` (or detail path) via `PROTECTED_ROUTES` (or equivalent) when the detail page lands — feed already links there ungated until S-03.
- **Unknowns:** —
- **Risk:** Graph readability across viewports (including phone-while-cooking) is the load-bearing UX bet and the main time risk called out in PRD FR-004 — placed as soon as feed + seed exist because this is the market-feedback signal.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID            | Suggested issue title                                      | Ready for `/10x-plan` | Notes                                      |
| ---------- | -------------------- | ---------------------------------------------------------- | --------------------- | ------------------------------------------ |
| F-01       | recipe-graph-seed    | Minimal recipe-graph data contract + seed catalog          | yes                   | Run `/10x-plan recipe-graph-seed`          |
| S-01       | magic-link-and-terms | Magic-link sign-in + terms acceptance                      | yes                   | Parallel with F-01                         |
| S-02       | recipe-feed          | Simple untargeted recipe feed                              | no                    | After F-01 and S-01                        |
| S-03       | recipe-graph-detail  | Recipe detail as readable graph + inventories              | no                    | North star — after S-02                    |

## Open Roadmap Questions

1. **What should an unauthenticated user see when hitting a gated route — a public landing page or an immediate redirect into magic-link sign-in?** — Owner: user. Block: no (MVP can ship with either; pick before implementation of ungated surfaces).

## Parked

- **Search / filter by ingredient or technique (FR-008)** — Why parked: Secondary Success Criterion only; top blocker is time — not required to prove the product works.
- **Social / progress features (brag posts, comments, photos)** — Why parked: PRD §Non-Goals; deferred until scale makes them meaningful.
- **User-generated recipes and moderation** — Why parked: PRD §Non-Goals; seed/catalog content only for MVP.
- **Full auth set (email+password, OAuth)** — Why parked: PRD §Non-Goals; magic link only in MVP.
- **Targeted / ML feed ranking** — Why parked: PRD §Non-Goals; keep untargeted.
- **Ambition / skill-progression product tracks** — Why parked: PRD §Non-Goals; graph foundation first.
- **Favorites and “cooked” status** — Why parked: PRD §Non-Goals; out of first ship.
- **Offline-first** — Why parked: PRD §Non-Goals; not a quality target for MVP.

## Milestone History

(Empty — first milestone.)

## Done

- **F-01: (foundation) a minimal recipe-as-graph data contract and seed catalog exist so the feed and recipe detail can read real content end-to-end.** — Archived 2026-10-11 → `context/archive/2026-10-05-recipe-graph-seed/`. Lesson: —.
- **S-01: user can register or sign in via magic link and accept the terms of service before accessing gated product flows.** — Archived 2026-10-17 → `context/archive/2026-10-11-magic-link-and-terms/`. Lesson: —.
- **S-02: authenticated user can view a simple untargeted feed of recipes and open one.** — Archived 2026-10-19 → `context/archive/2026-10-17-recipe-feed/`. Lesson: —.
- **S-03: user can open a recipe and see it as a readable graph (ingredient/stage vertices, technique edges) with exposed ingredients (quantities), culinary tools, and required skills/techniques.** — Archived 2026-10-21 → `context/archive/2026-10-20-recipe-graph-detail/`. Lesson: —.
