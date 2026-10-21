# Recipe graph detail (S-03) — Plan Brief

> Full plan: `context/changes/recipe-graph-detail/plan.md`
> Research: `context/changes/recipe-graph-detail/research.md`

## What & Why

Authenticated cooks opening a feed card need the recipe as a readable execution graph with ingredients, tools, and skills — the US-01 north star (FR-004–007). S-03 closes magic-link → terms → feed → cookable detail without rebuilding the F-01 data model.

## Starting Point

`getRecipeBySlug` already returns `RecipeDetail` (nodes, edges, derived inventories). Feed links to `/recipes/<slug>`, but the page is missing and `/recipes` is ungated. No graph library is installed; research favors SSR flow-document over React Flow.

## Desired End State

A gated `/recipes/[slug]` shows inventories and a scrollable HTML flow-document graph with stage anchors; amounts stay list-first with an optional node toggle; parallel joins get SVG polish when time allows; smoke covers gate + happy path.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| -------- | ------ | ---------------- | ------ |
| Graph UI | SSR flow-document (P1) + SVG only for parallel joins | Best fit for small seed, Astro SSR, Cloudflare, phone FR-004; libraries are escalation | Research + Plan |
| Inventories layout | Graph primary; beside on desktop, below on mobile | Matches PRD “graph primary… inventories alongside” on narrow viewports | Plan |
| Missing slug / errors | Distinct not-found vs error (feed-style) | User can tell bad link from outage | Plan |
| Empty tools/skills | Show section + “none required” | Empty means checked, not missing UI | Plan |
| Quantities on nodes | Default list-only; toggle enables node amounts | PRD volumes on list; denser nodes available without second fetch | Plan |
| Mobile navigation | Document scroll + stage anchors | Navigable without pan/zoom library | Plan |
| Time cut | Drop SVG join polish first; keep gate, inventories, HTML flow | Protects US-01 must-haves | Plan |
| Testing | Lint/build + derive tests + smoke gate/detail; graph UI manual on phone | Matches repo smoke culture; FR-004 needs human eye | Plan |
| Auth gate | Add `"/recipes"` to `PROTECTED_ROUTES` | S-02 carry-over; detail must not stay public | Research / Roadmap |

## Scope

**In scope:**
- Middleware gate for `/recipes`
- SSR `/recipes/[slug]` over `getRecipeBySlug`
- Inventories UI from DTO + empty states
- Flow-document graph, stage jumps, amount toggle
- SVG parallel-join polish (cuttable phase)
- Smoke + README accuracy if needed

**Out of scope:**
- Graph libraries as default; new schema/seed; REST; `/recipes` index
- Search, favorites, UGC, DAG DB checks, skill-progression product

## Architecture / Approach

```mermaid
flowchart LR
  Feed["/feed_card"] --> Detail["/recipes/slug_SSR"]
  Middleware[PROTECTED_ROUTES] --> Detail
  Detail --> GetBySlug[getRecipeBySlug]
  GetBySlug --> DTO[RecipeDetail]
  DTO --> Inventories[Ingredients_tools_skills]
  DTO --> FlowDoc[HTML_flow_document]
  FlowDoc --> SvgJoin[SVG_join_polish_optional]
```

Cookie Supabase client + existing service only. No client refetch of the graph.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Gate + page load | Protected `[slug]` + ok/not-found/error | Conflating null recipe with thrown errors |
| 2. Inventories | FR-005–007 lists + empty copy | Layout not matching desktop/mobile split |
| 3. Flow-document graph | HTML DAG, anchors, amount toggle | Flattening parallel joins into a fake list |
| 4. SVG parallel joins | Pasta branch/join cues | Time sink — first cut if needed |
| 5. Verification | Smoke + US-01 + phone FR-004 | Smoke env/session gaps |

**Prerequisites:** F-01 and S-02 done; local Supabase seed for manual/smoke  
**Estimated effort:** ~2–4 sessions across 5 phases (Phase 4 optional under time cut)

## Open Risks & Assumptions

- HTML flow may under-communicate pasta joins until Phase 4; acceptable if Phase 4 is cut consciously.
- Amount toggle assumed implementable without a heavy React island (CSS/progressive enhancement).
- Seed graphs stay small; layout is not designed for huge UGC recipes.

## Success Criteria (Summary)

- Cook opens a feed recipe and can cook from graph + inventories without reconstructing prose.
- `/recipes` is gated; bad slug ≠ service error.
- Smoke proves anonymous redirect and signed-in detail 200; phone-width graph stays usable.
