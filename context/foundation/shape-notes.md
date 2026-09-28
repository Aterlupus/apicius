---
project: Apicius
context_type: greenfield
created: 2026-09-27
updated: 2026-09-28
timeline_budget:
  mvp_weeks: 3
  hard_deadline: 2026-11-04
  after_hours_only: true
product_type: web-app
target_scale:
  users: small
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: primary pain category
      decision: "Leading: workflow friction (recipe as wall of text → concrete steps). Supporting: trapped data (ingredients/tools buried in prose); missing capability (match recipes to fridge contents)."
    - topic: primary persona
      decision: "Culinary self-developer; 'just cook tonight' is a narrower everyday use case inside that persona, not a separate product."
    - topic: insight
      decision: "Graph recipes for intellectual consumption of the whole plan; structured skill progression is rare in cooking content; product that actively challenges growth is almost unseen (MVP lays foundation; ambitions deferred)."
    - topic: auth strategy
      decision: "Login via magic link (passwordless). Flat user model — no roles in MVP. Email+password and OAuth explicitly out of MVP scope (deferred)."
    - topic: mvp flow scope
      decision: "Primary path: magic link (+ terms) → simple untargeted feed → recipe detail as readable graph + ingredients + culinary tools + required skills/techniques. Out of Primary: favorites, cooked, comments/photos. Search/filter by ingredient or technique is Secondary only."
    - topic: FR-004 open-from-feed
      decision: "Removed as redundant; opening a recipe is implied by feed + recipe view FRs. Remaining FRs renumbered sequentially."
    - topic: required skills in MVP
      decision: "MVP exposes required skills/techniques alongside ingredients and utensils (must-have); not only as edge labels on the graph."
    - topic: timeline aim
      decision: "Hard aim 2026-11-04 (course Term 1 / distinction window); after-hours only. Comfortable if actual submit slips toward December rather than aiming later from the start."
  frs_drafted: 8
  quality_check_status: accepted
---

## Seed idea

Apicius — cooking recipes as graphs: vertices = ingredients (raw or intermediate states), edges = techniques/steps. Derive shopping list and required tools from the graph; search/filter by ingredients/techniques. Multi-user accounts. For Nov 4 MVP: auth + personal recipe graphs + shopping/tools derivation + filter/search. Ambitions/skill pathways and progress posts are deferred unless we deliberately keep a thin social stub. Goal: agent-native delivery on an unfamiliar stack; verification via architecture + tests / selective review.

## Vision & Problem Statement

A home cook working from a typical recipe page often does not notice the cost: they push through prose to reconstruct concrete steps, discover mid-cook that a second pan (or other tool) was required, or fail to find a recipe that consumes what is already in the fridge. The leading pain is workflow friction — turning a wall of text into an executable plan. Supporting pains are trapped data (ingredients and tools buried in narrative) and the missing ability to search/filter by what they have or by techniques they care about.

The insight: representing a recipe as a graph (ingredient/stage vertices, technique edges) makes the whole plan visible with less reading; structured progression of culinary skill is rare in cooking content; a product that deliberately challenges the cook to get better is almost unseen. MVP ships the graph foundation (readable plan, derived shopping list and tools, search/filter). Ambitions / skill pathways and social progress posts stay out of first ship.

Scale note (100× handful of users): social proof (“I cooked this”) becomes meaningful; content volume forces a predictive feed; user-authored recipes then require moderation — all deferred beyond MVP.

## User & Persona

**Primary:** Someone actively developing their culinary skill — wants clearer recipes, awareness of required tools/ingredients, and a path toward harder dishes over time. Reaches for the product when planning or cooking a dish and when deciding what to cook from available ingredients or techniques to practice.

**Everyday use case (same persona, narrower moment):** “I just want to cook something tonight” — needs a plainly laid-out recipe plus ingredients and tools. Not a separate product; a frequent entry point inside the same persona.

## Access Control

Multi-user web app. Sign-in via magic link (passwordless email). Email+password and OAuth are out of MVP scope (deferred to a fuller auth set later).

Flat model: every authenticated user has the same capabilities. No admin/member/guest roles in MVP.

Unauthenticated users cannot use gated product flows (exact public landing vs redirect — open if needed later).

## Success Criteria

### Primary
- An authenticated user opens a simple untargeted feed, opens a recipe, and sees it as a readable graph with exposed ingredients, culinary tools, and required skills/techniques — enough to cook from without reconstructing the plan from prose.

### Secondary
- Simple search / filter by ingredient or technique (nice-to-have for first ship; not required to prove the product works).

### Guardrails
- Account privacy: magic-link sign-in only grants access for the intended email; no cross-user session leakage.
- Graph readability on any resolution: the recipe graph remains usable (legible, navigable) across viewport sizes — including phone while cooking.

## Functional Requirements

### Authentication
- FR-001: User can register or sign in via magic link (passwordless email). Priority: must-have
  > Socrates: Counter-argument considered: magic link alone is inconvenient long-term; a full auth set is email+password + magic link + OAuth. Resolution: kept for MVP as the least-burden path; email+password and OAuth explicitly out of MVP scope (deferred).
- FR-002: User can accept the terms of service during registration/sign-in before accessing the product. Priority: must-have
  > Socrates: Counter-arguments considered weak (footer link only / soft acceptance). Resolution: kept; terms link is needed anyway and an acceptance checkbox is cheap.

### Feed
- FR-003: Authenticated user can view a simple untargeted feed of recipes. Priority: must-have
  > Socrates: No counter-argument; it stands as written.

### Recipe as graph
- FR-004: Authenticated user can view a recipe as a readable graph (ingredient/stage vertices, technique edges). Priority: must-have
  > Socrates: Counter-arguments considered: graph UX harder than a step list; ship structured steps first; graph render may consume the 3-week budget. Resolution: kept — graph presentation is core value.
- FR-005: Authenticated user can see an exposed list of ingredients for the open recipe (including quantities). Priority: must-have
  > Socrates: Counter-argument considered: duplicates graph vertices. Resolution: kept; the graph does not necessarily present ingredient volumes — those always live on the list.
- FR-006: Authenticated user can see the culinary tools required for the open recipe. Priority: must-have
  > Socrates: Counter-arguments considered: tools as nice-to-have / unclear derivation without a solid graph model. Resolution: kept — culinary tools are a second list alongside ingredients.
- FR-007: Authenticated user can see the culinary skills/techniques required for the open recipe (e.g. whether demi-glace is a prerequisite). Priority: must-have
  > Socrates: Added in Phase 5 as core value, not only graph edge labels. Counter-argument considered: expands MVP surface beyond ingredients/tools. Resolution: kept as must-have — skills are part of what the cook must know before starting.

### Search (Secondary)
- FR-008: Authenticated user can search or filter recipes by ingredient or technique. Priority: nice-to-have
  > Socrates: No counter-argument; it stands as nice-to-have.

## User Stories

### US-01: From magic link to a readable recipe

**Given** the user has an email address and is not signed in  
**When** they sign in via magic link, accept the terms of service, open the feed, and open a recipe  
**Then** they see that recipe as a readable graph with exposed ingredients, culinary tools, and required skills/techniques

## Business Logic

The application presents a recipe as a readable graph and explicitly surfaces the ingredients, culinary tools, and skills/techniques the cook needs — including whether a technique such as demi-glace is a prerequisite.

The cook’s input is choosing a recipe (from the feed or later search). The application’s output is a structured plan: the graph for the whole procedure, plus three clear inventories — ingredients (with quantities), utensils, and required skills — so the cook can judge readiness before starting.

The user meets this rule on the recipe detail view after opening an item from the feed: the graph is the primary representation; the inventories sit alongside it rather than buried in prose.

## Non-Functional Requirements

- Magic-link sign-in grants access only for the intended email; sessions do not leak across users.
- The recipe graph remains usable (legible and navigable) across viewport sizes, including a phone while cooking.
- After sign-in, the first recipes in the feed appear without a long wait (user-perceived load on the order of a few seconds). Feed ranking may stay trivial/untargeted in MVP.
- A magic link is only valid within a bounded time window; an expired or already-used link does not sign the user in.

## Non-Goals

- Social / progress features (brag posts, comments, photos of cooked dishes) — deferred until scale makes them meaningful.
- User-generated recipes and the moderation they require — seed/catalog content only for MVP.
- Full auth set (email+password, OAuth) — magic link only in MVP.
- Targeted / ML feed ranking — keep a simple untargeted algorithm.
- Ambition / skill-progression product tracks — graph foundation first; structured growth later.
- Favorites and “cooked” status — out of first ship.
- Offline-first — not a quality target for MVP.

## Forward: tech-stack

User preference (not a PRD commitment): expect a natural backend + frontend split for the web app unless a later stack-selection step surfaces a compelling alternative.

## Quality cross-check

All soft-gate items present (Access Control, Business Logic one-sentence rule, project artifacts, timeline-cost ≤ 3 weeks, Non-Goals). No gaps. Status: accepted.
