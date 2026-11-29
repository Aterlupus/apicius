# Pantry Rename UI — Plan Brief

> Full plan: `context/changes/pantry-rename-ui/plan.md`

## What & Why

We are adding inline rename for pantry items on `/feed` so the pantry UI exposes
the missing update step in CRUD. The goal is to make typo fixes and small label
edits convenient without reopening the wider pantry/feed slice that is already
shipped.

## Starting Point

Today the pantry panel on `/feed` supports add and delete only. The backend
rename endpoint already exists and the feed already recomputes pantry matching
after pantry mutations by fully reloading the page.

## Desired End State

Users can double-click a pantry item, edit it inline, save with `Enter` or
`blur`, and cancel with `Escape`. Rename continues to honor the existing trim,
case-insensitive uniqueness, and SSR feed-match behavior, so the UX improves
without changing pantry semantics.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Feature scope | UI-only rename slice | The backend update path already exists, so the missing value is exposing it safely in the current panel. |
| Save behavior | `Enter` and `blur` both save | This matches the requested UX while keeping edit completion fast and familiar. |
| Cancel behavior | `Escape` restores the original value | Cancel should be explicit and must not leave partial edits or accidental saves behind. |
| Match synchronization | Keep full reload after successful rename | Feed matching is SSR-driven today, so reusing the existing refresh path is the smallest stable option. |
| Test strategy | Lint + `astro check` + manual interaction checks | The repo does not currently show a lightweight React interaction harness for this thin UI feature. |

## Scope

**In scope:**

- Inline edit mode for existing pantry items on `/feed`
- Focus, save, cancel, pending, and error states around rename
- Reuse of the existing `/api/pantry/update` path
- Manual verification that recipe matching still updates after rename

**Out of scope:**

- Pantry schema or API redesign
- Optimistic client-side feed updates
- Pantry panel redesign or multi-item simultaneous editing
- New test infrastructure added only for this slice

## Architecture / Approach

The change stays centered in `src/components/pantry/PantryPanel.tsx`. Add a
single-item edit state, swap a chip into an inline input on double-click, post
rename requests to the existing update endpoint, and keep the current
`refreshFeedAfterPantryChange()` success path so `/feed` SSR recomputes pantry
matching after rename.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Inline Rename In Pantry Panel | Existing pantry chips gain inline edit/save/cancel behavior on `/feed` | `blur` and `Enter` may both fire, causing duplicate save attempts unless guarded |

**Prerequisites:** Existing pantry CRUD slice remains intact; `/api/pantry/update`
and SSR pantry matching continue to be the source of truth.
**Estimated effort:** ~1 small implementation session

## Open Risks & Assumptions

- The current full reload after pantry mutations is acceptable UX for rename as
  well as add/delete
- Manual interaction checks are enough unless implementation forces extracted
  logic that deserves direct automated coverage

## Success Criteria (Summary)

- Pantry items can be renamed inline on `/feed` through double-click, `Enter`,
  `blur`, and `Escape`
- Duplicate normalized renames still surface the existing pantry error path
- Feed matching remains correct after a successful rename reload
