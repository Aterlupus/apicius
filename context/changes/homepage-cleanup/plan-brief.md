# Homepage Cleanup — Plan Brief

> Full plan: `context/changes/homepage-cleanup/plan.md`

## What & Why

We are replacing the default starter landing page on `/` with a very simple
public placeholder branded as Apicius. The goal is to stop exposing scaffold
messaging on the homepage while keeping the change intentionally small and easy
to verify.

## Starting Point

Today the root route renders `Welcome`, and that component still presents the
project as `10x Astro Starter` with starter-focused feature cards and copy. The
shared layout also still uses the starter name as the fallback browser title.

## Desired End State

The homepage becomes a stable public Apicius surface with simple branded copy
and no starter-template messaging. Signed-in and signed-out users see the same
page, with existing navigation behavior preserved through the current top bar.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| -------- | ------ | ---------------- |
| Homepage shape | Very simple placeholder | The request is to clean the default page, not to design a full landing page. |
| Audience behavior | Same public page for everyone | The user explicitly chose one public homepage without auth-based branching. |
| Scope | Thin homepage-only cleanup | The visible problem lives on `/`, so the change should stay focused and low-risk. |

## Scope

**In scope:**

- Replace starter copy on the homepage with Apicius branding
- Keep the page public for both guests and signed-in users
- Remove the starter default page title where it affects homepage branding

**Out of scope:**

- Full marketing landing-page design
- Auth redirects or separate logged-in homepage behavior
- Repository-wide rebranding of docs, package names, or starter history

## Architecture / Approach

The change stays inside the current homepage composition: update
`src/pages/index.astro` to set explicit homepage metadata, replace starter
content inside `src/components/Welcome.astro`, and align the layout fallback
title in `src/layouts/Layout.astro` so no default starter branding leaks into
the browser tab.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Replace Starter Homepage With Apicius Placeholder | Public `/` shows simple Apicius-branded placeholder content | Scope creep into a fuller landing-page redesign |

**Prerequisites:** Existing homepage structure remains in place; no upstream
research or migrations are required.
**Estimated effort:** ~1 small implementation session

## Open Risks & Assumptions

- "Simple placeholder" should remain intentionally minimal; adding product
  sections or richer marketing content would expand the scope
- Other starter references may still exist elsewhere in the repo, but this plan
  focuses only on the homepage surface and shared fallback title

## Success Criteria (Summary)

- Visiting `/` shows Apicius branding instead of starter-template messaging
- The homepage works the same way for guests and signed-in users
- Homepage metadata no longer exposes the starter name in the browser tab
