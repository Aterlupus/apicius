---
project: Apicius
version: 2
status: draft
created: 2026-09-28
updated: 2026-11-26
context_type: greenfield
product_type: web-app
target_scale:
  users: small
timeline_budget:
  mvp_weeks: 3
  hard_deadline: 2026-11-04
  after_hours_only: true
---

## Vision & Problem Statement

A home cook working from a typical recipe page often does not notice the cost: they push through prose to reconstruct concrete steps, discover mid-cook that a second pan (or other tool) was required, or fail to find a recipe that consumes what is already in the fridge. The leading pain is workflow friction — turning a wall of text into an executable plan. Supporting pains are trapped data (ingredients and tools buried in narrative) and the missing ability to search/filter by what they have or by techniques they care about.

The insight: representing a recipe as a graph (ingredient/stage vertices, technique edges) makes the whole plan visible with less reading; structured progression of culinary skill is rare in cooking content; a product that deliberately challenges the cook to get better is almost unseen. MVP ships the graph foundation (readable plan, derived shopping list and tools, search/filter). Ambitions / skill pathways and social progress posts stay out of first ship.

Scale note (100× handful of users): social proof (“I cooked this”) becomes meaningful; content volume forces a predictive feed; user-authored recipes then require moderation — all deferred beyond MVP.

## User & Persona

**Primary:** Someone actively developing their culinary skill — wants clearer recipes, awareness of required tools/ingredients, and a path toward harder dishes over time. Reaches for the product when planning or cooking a dish and when deciding what to cook from available ingredients or techniques to practice.

**Everyday use case (same persona, narrower moment):** “I just want to cook something tonight” — needs a plainly laid-out recipe plus ingredients and tools. Not a separate product; a frequent entry point inside the same persona.

## Success Criteria

### Primary
- An authenticated user opens a simple untargeted feed, opens a recipe, and sees it as a readable graph with exposed ingredients, culinary tools, and required skills/techniques — enough to cook from without reconstructing the plan from prose.

### Secondary
- An authenticated user manages a personal pantry (“what’s in the fridge”) and sees the feed ranked or filtered by how well each recipe matches what they have — enough to pick something cookable tonight without a free-text search box.

### Guardrails
- Account privacy: magic-link sign-in only grants access for the intended email; no cross-user session leakage.
- Pantry privacy: each user only reads and writes their own pantry items.
- Graph readability on any resolution: the recipe graph remains usable (legible, navigable) across viewport sizes — including phone while cooking.

## User Stories

### US-01: From magic link to a readable recipe

- **Given** the user has an email address and is not signed in
- **When** they sign in via magic link, accept the terms of service, open the feed, and open a recipe
- **Then** they see that recipe as a readable graph with exposed ingredients, culinary tools, and required skills/techniques

### US-02: From fridge to a matching recipe

- **Given** the user is signed in and has accepted the terms
- **When** they add, edit, or remove items in their pantry and open the feed
- **Then** they see recipes ordered or filtered by match against their pantry (and can still open a recipe as a readable graph)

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

### Pantry and feed match (Secondary → now in scope for next milestone)
- FR-008: Authenticated user can create, read, update, and delete personal pantry items (“what’s in the fridge”). Priority: must-have for M-2
  > Socrates: Counter-argument considered: free-text search on the catalog without a pantry. Resolution: pantry is the domain object — it gives real CRUD and grounds filter/match in “what I have,” which is the supporting pain in the vision. Free-text search by arbitrary ingredient/technique stays deferred.
- FR-009: Authenticated user sees the recipe feed filtered or ranked by how well each recipe’s ingredients match their pantry. Priority: must-have for M-2
  > Socrates: Counter-argument considered: show a static “coverage %” only on detail. Resolution: feed-level match is the decision aid for “what can I cook tonight”; keep matching simple (label overlap / coverage score), not ML ranking or synonym graphs.

## Non-Functional Requirements

- Magic-link sign-in grants access only for the intended email; sessions do not leak across users.
- Pantry rows are scoped to the owning user; no cross-user pantry reads or writes.
- The recipe graph remains usable (legible and navigable) across viewport sizes, including a phone while cooking.
- After sign-in, the first recipes in the feed appear without a long wait (user-perceived load on the order of a few seconds). When a pantry exists, match ranking may reorder the same catalog without adding a long wait.
- A magic link is only valid within a bounded time window; an expired or already-used link does not sign the user in.

## Business Logic

The application presents a recipe as a readable graph and explicitly surfaces the ingredients, culinary tools, and skills/techniques the cook needs — including whether a technique such as demi-glace is a prerequisite.

The cook’s input is choosing a recipe (from the feed, optionally guided by pantry match). The application’s output is a structured plan: the graph for the whole procedure, plus three clear inventories — ingredients (with quantities), utensils, and required skills — so the cook can judge readiness before starting.

When the cook maintains a pantry, the application additionally decides which catalog recipes fit what they have: it compares pantry item labels to each recipe’s derived ingredient inventory and surfaces a simple coverage signal on the feed (e.g. matched count or score). Empty pantry → untargeted feed (same as US-01).

The user meets the graph rule on the recipe detail view after opening an item from the feed: the graph is the primary representation; the inventories sit alongside it rather than buried in prose.

## Access Control

Multi-user web app. Sign-in via magic link (passwordless email). Email+password and OAuth are out of MVP scope (deferred to a fuller auth set later).

Flat capability model: every authenticated user has the same product capabilities. Pantry data is per-user (owner-scoped). No admin/member/guest roles in MVP.

Unauthenticated users cannot use gated product flows (exact public landing vs redirect — see Open Questions).

## Non-Goals

- Social / progress features (brag posts, comments, photos of cooked dishes) — deferred until scale makes them meaningful.
- User-generated recipes and the moderation they require — seed/catalog content only for MVP.
- Full auth set (email+password, OAuth) — magic link only in MVP.
- Free-text catalog search by arbitrary ingredient or technique string — deferred; pantry match covers the “what I have” path.
- Targeted / ML feed ranking or synonym/ontology matching — keep pantry match deterministic and simple.
- Ambition / skill-progression product tracks — graph foundation first; structured growth later.
- Favorites and “cooked” status — out of first ship.
- Offline-first — not a quality target for MVP.

## Open Questions

1. **What should an unauthenticated user see when hitting a gated route — a public landing page or an immediate redirect into magic-link sign-in?** — TBD by user. Block: no (MVP can ship with either; pick before implementation of ungated surfaces).
