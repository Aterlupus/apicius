# Homepage Cleanup Implementation Plan

## Overview

Replace the default starter landing page on `/` with a very simple public
placeholder branded as Apicius. The goal is to remove visible "Astro starter"
copy from the homepage without turning this change into a larger landing-page
design project.

## Current State Analysis

The homepage route currently renders only the shared `Welcome` component, so
all visible starter content for `/` is concentrated in one place. That
component includes starter branding, product copy, a sign-in CTA, and feature
cards describing the scaffold rather than the Apicius product. The shared
layout also still defaults the browser title to the starter name.

## Desired End State

Visiting `/` shows a stable public page branded as Apicius, with simple copy
that explains the product at a high level and does not expose starter-template
messaging. The route keeps working for signed-out and signed-in visitors
without branching behavior.

### Key Discoveries:

- `src/pages/index.astro` renders only `Welcome` inside `Layout`, making the
  homepage entrypoint very small and low-risk to swap.
- `src/components/Welcome.astro` contains the full starter hero, CTA, and
  feature-card content that currently leaks scaffold messaging onto `/`.
- `src/components/Topbar.astro` already supports both guest and signed-in users,
  so the homepage can remain public without adding auth logic.
- `src/layouts/Layout.astro` still defaults the page title to `10x Astro Starter`,
  which is a second visible source of starter branding.

## What We're NOT Doing

- Building a full marketing landing page
- Changing homepage behavior based on auth state
- Redesigning the global navigation or sign-in flow
- Rebranding the whole repository, docs, or package metadata

## Implementation Approach

Keep the change intentionally thin: reuse the existing homepage structure and
top bar, replace starter-specific copy in the homepage component with a simple
Apicius placeholder, and remove the remaining starter default title from the
shared layout so the browser tab does not keep exposing the scaffold name.

## Phase 1: Replace Starter Homepage With Apicius Placeholder

### Overview

Ship a branded but minimal public homepage by updating the route metadata and
the single component that currently owns the starter landing content.

### Changes Required:

#### 1. Homepage route metadata

**File**: `src/pages/index.astro`

**Intent**: Set homepage-specific metadata instead of relying on shared
defaults. This keeps the root route clearly branded even if the shared layout
continues to serve other pages.

**Contract**: The `/` route should pass an explicit `title` prop to
`Layout` appropriate for the public Apicius homepage.

#### 2. Homepage placeholder content

**File**: `src/components/Welcome.astro`

**Intent**: Replace the scaffold marketing copy and starter feature cards with
simple Apicius-first messaging. Preserve the existing public-shell structure so
the change stays cosmetic and low-risk.

**Contract**: The component should remain a static public Astro view, keep
`Topbar`, and render concise branded content for Apicius instead of starter
language such as "10x Astro Starter", generic scaffold benefits, or stack
promotion.

#### 3. Shared fallback title

**File**: `src/layouts/Layout.astro`

**Intent**: Remove the starter name from the layout fallback so pages that do
not pass a title no longer leak template branding.

**Contract**: The default `title` prop value should use Apicius branding rather
than the starter name, without changing the layout API.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Build passes: `npm run build`

#### Manual Verification:

- Opening `/` shows Apicius branding and no visible "Astro starter" messaging
- The homepage remains public and renders for both signed-out and signed-in
  sessions
- The browser tab for `/` uses Apicius branding instead of the starter default

---

## Testing Strategy

### Unit Tests:

- No new unit tests; the change is static homepage presentation and metadata

### Integration Tests:

- Rely on existing build and lint coverage for this thin UI/content update

### Manual Testing Steps:

1. Start the app and open `/` as a signed-out visitor
2. Confirm the hero/placeholder copy references Apicius and not the starter
3. Sign in, revisit `/`, and confirm the page remains the same public surface

## Performance Considerations

This change should remain performance-neutral because it removes content
complexity rather than adding runtime behavior.

## Migration Notes

No data or API migration is required.

## References

- Homepage route: `src/pages/index.astro`
- Homepage component: `src/components/Welcome.astro`
- Shared layout metadata: `src/layouts/Layout.astro`
- Auth-aware top bar: `src/components/Topbar.astro`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a
> step lands.

### Phase 1: Replace Starter Homepage With Apicius Placeholder

#### Automated

- [x] 1.1 Lint passes: `npm run lint` — 42033b6
- [x] 1.2 Build passes: `npm run build` — 42033b6

#### Manual

- [x] 1.3 Opening `/` shows Apicius branding and no visible "Astro starter" messaging — 42033b6
- [x] 1.4 The homepage remains public and renders for both signed-out and signed-in sessions — 42033b6
- [x] 1.5 The browser tab for `/` uses Apicius branding instead of the starter default — 42033b6
