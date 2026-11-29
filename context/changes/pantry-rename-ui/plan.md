# Pantry Rename UI Implementation Plan

## Overview

Expose inline rename for pantry items on `/feed` so the pantry UI has a real
update path in CRUD. Keep the change intentionally small by reusing the
existing pantry update endpoint, existing normalize/unique behavior, and the
current full-page refresh path that recomputes SSR feed matching after pantry
changes.

## Current State Analysis

The pantry UI already supports add and delete in
`src/components/pantry/PantryPanel.tsx`, but every existing item is rendered as
a delete-only chip. The backend update path already exists at
`src/pages/api/pantry/update.ts` and delegates to
`src/lib/services/pantry.ts`, where labels are trimmed and duplicate
normalized labels surface as the existing pantry error. Feed matching on
`/feed` is SSR-only, so the client island currently relies on a full reload
after pantry mutations to keep recipe ranking and missing-label output
accurate.

## Desired End State

Users can rename any pantry item directly inside the pantry panel on `/feed` by
double-clicking it, editing in place, and saving with `Enter` or `blur`.
`Escape` cancels the edit and restores the old value. Failed saves stay in edit
mode with a clear error, and successful saves continue to use the existing
reload path so pantry matching remains correct after rename.

### Key Discoveries:

- `src/components/pantry/PantryPanel.tsx` already centralizes pantry mutation
  UX and has the shared `postPantry()` + `refreshFeedAfterPantryChange()`
  helpers, so rename can fit as a small extension instead of a panel rewrite.
- `src/pages/api/pantry/update.ts` already validates `id` and trimmed `label`,
  and `src/lib/services/pantry.ts` already preserves the duplicate normalized
  label rule through `PANTRY_DUPLICATE_MESSAGE`.
- `src/pages/feed/index.astro` recomputes pantry-driven feed ordering on the
  server from `pantryItems.map((item) => item.label)`, so a successful rename
  should continue to force a page reload rather than attempting a local client
  sync.
- The repo does not currently show a lightweight React interaction test harness,
  so the highest-value verification for this slice is lint/typecheck plus
  focused manual behavior checks.

## What We're NOT Doing

- Rebuilding the pantry panel layout or moving pantry management out of `/feed`
- Adding optimistic client-side pantry/feed synchronization
- Changing the label-only pantry model, normalization rules, uniqueness rules,
  or pantry-match algorithm
- Introducing new API routes, database changes, or concurrent multi-item edit
  behavior
- Adding a new browser test harness just for this small UI slice

## Implementation Approach

Extend `PantryPanel` with a single-item inline edit state and reuse the
existing JSON pantry mutation pattern. A chip enters edit mode on double-click,
swaps its label for a focused input, and submits to `/api/pantry/update` using
the same `Accept: application/json` flow as add/delete. Successful rename keeps
the existing reload behavior; failed rename preserves edit state and surfaces a
clear error without creating misleading simultaneous save/delete affordances.

## Critical Implementation Details

`blur` and `Enter` can easily fire back-to-back on the same input, so the
rename flow needs a small guard to prevent duplicate submits. If the trimmed
value is unchanged from the original label, the component should exit edit mode
without issuing an update request.

---

## Phase 1: Inline Rename In Pantry Panel

### Overview

Ship inline pantry rename inside the existing `/feed` pantry panel without
changing backend contracts or the SSR feed-matching flow.

### Changes Required:

#### 1. Pantry panel edit state and event flow

**File**: `src/components/pantry/PantryPanel.tsx`

**Intent**: Add a focused single-item rename mode that fits the current pantry
island instead of introducing a separate edit surface. The component should
continue to own all pantry mutation UX in one place.

**Contract**: Track exactly one active edit at a time, including current input
value, pending rename state, and rename-local error clearing. Double-click on
an item enters edit mode; `Escape` exits edit mode without a request; unchanged
trimmed values exit edit mode without saving.

#### 2. Inline input rendering and save/cancel behavior

**File**: `src/components/pantry/PantryPanel.tsx`

**Intent**: Replace the static chip label with an inline input only while that
item is being edited, while keeping the surrounding panel visually familiar.

**Contract**: The edit input autofocuses when shown, saves on `Enter` or
`blur`, disables while its request is pending, and keeps the old value
restorable on cancel. During rename save, the same item must not present a
misleading removable-chip UI.

#### 3. Existing pantry update API reuse

**File**: `src/components/pantry/PantryPanel.tsx`, `src/pages/api/pantry/update.ts`

**Intent**: Reuse the already shipped update path rather than duplicating
normalization or validation logic in the client.

**Contract**: Rename submits `id` and `label` to `/api/pantry/update` via the
same JSON fetch pattern used by add/delete. Backend route behavior remains the
source of truth for trim, validation, uniqueness, and pantry-scoped errors.

#### 4. Feed match preservation through existing reload path

**File**: `src/components/pantry/PantryPanel.tsx`, `src/pages/feed/index.astro`

**Intent**: Preserve the current SSR recomputation behavior so a rename updates
recipe matching without adding client-side reconciliation complexity.

**Contract**: Successful rename ends in the existing
`refreshFeedAfterPantryChange()` flow; no extra feed-side code changes are
required unless the implementation reveals a coupling gap.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Astro type/app check passes: `npx astro check`

#### Manual Verification:

- On `/feed`, double-clicking an existing pantry item enters inline edit mode
  and focuses the input
- Pressing `Enter` saves once, reloads the page, and shows the renamed label
- Blurring the edited input saves once and preserves correct pantry state after
  reload
- Pressing `Escape` cancels editing and restores the original label without
  saving
- Renaming to a duplicate normalized label shows the existing pantry error and
  does not leave the UI in a misleading saved state
- Renaming a pantry item that affects recipe ingredients still updates feed
  matching correctly after reload

**Implementation Note**: After completing this phase and all automated
verification passes, pause here for manual confirmation from the human that the
manual testing was successful before proceeding to commit/review.

---

## Testing Strategy

### Unit Tests:

- No new unit tests are required unless implementation introduces extracted
  non-trivial helper logic worth locking directly

### Integration Tests:

- Rely on existing application-level checks (`eslint` and `astro check`) for
  this thin UI slice

### Manual Testing Steps:

1. Sign in and open `/feed`
2. Double-click one pantry chip and confirm the input receives focus with the
   current label
3. Rename with `Enter`, then repeat with `blur`, and confirm the new label is
   visible after reload
4. Start another rename and press `Escape`; confirm the original label remains
5. Try renaming an item to a case/trim-equivalent duplicate and confirm the
   existing pantry error appears
6. Rename an item that should affect pantry matching and confirm the feed order
   or missing-label output updates after reload

## Performance Considerations

This change should remain performance-neutral because it reuses the current
single-request pantry mutation flow and the existing full-page refresh path on
successful save.

## Migration Notes

No schema or data migration is required. The change is UI-only and reuses the
existing pantry update route.

## References

- Pantry UI: `src/components/pantry/PantryPanel.tsx`
- Feed SSR integration: `src/pages/feed/index.astro`
- Pantry update API: `src/pages/api/pantry/update.ts`
- Pantry mutation helpers: `src/pages/api/pantry/_shared.ts`
- Pantry service normalization and uniqueness: `src/lib/services/pantry.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a
> step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Inline Rename In Pantry Panel

#### Automated

- [x] 1.1 Lint passes: `npm run lint` — 3b7a8f5
- [x] 1.2 Astro type/app check passes: `npx astro check` — 3b7a8f5

#### Manual

- [x] 1.3 Double-click enters inline edit mode with focus on `/feed` — 3b7a8f5
- [x] 1.4 `Enter` and `blur` each save once and show the renamed label after reload — 3b7a8f5
- [x] 1.5 `Escape` cancels editing and restores the original label without saving — 3b7a8f5
- [x] 1.6 Duplicate normalized rename shows the existing pantry error without misleading saved UI — 3b7a8f5
- [x] 1.7 Feed matching still updates correctly after rename-triggered reload — 3b7a8f5
