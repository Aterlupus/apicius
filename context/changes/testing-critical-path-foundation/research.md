---
date: 2026-11-25T21:16:12+01:00
researcher: arczi
git_commit: caf1566e45cacfdd0b6eaa01529fabf81d5e9310
branch: master
repository: apicius
topic: "Ground test-plan Phase 1 risks #3 #4 #5 #6 (gate, derive, abuse, feed)"
tags: [research, testing, middleware, smoke, derive-inventories, feed]
status: complete
last_updated: 2026-11-25
last_updated_by: arczi
---

# Research: Ground test-plan Phase 1 risks #3 #4 #5 #6

**Date**: 2026-11-25T21:16:12+01:00
**Researcher**: arczi
**Git Commit**: caf1566e45cacfdd0b6eaa01529fabf81d5e9310
**Branch**: master
**Repository**: apicius

## Research Question

Ground rollout Phase 1 of `context/foundation/test-plan.md` for risks #3, #4, #5, #6: verify failure paths in code, existing tests, cheapest useful layer, and corrections to Risk Response Guidance (not blindly accept). Write findings for `/10x-plan`.

## Summary

On this inspected tree (`caf1566`), Phase 1 should **extend `scripts/smoke.mjs` + keep `node:test` for derive** — not introduce Vitest or Playwright yet.

| Risk | Guidance verdict | Cheapest layer (verified) | Main gap vs current automation |
|------|------------------|---------------------------|--------------------------------|
| #3 gate | Confirmed (integration/smoke) | HTTP smoke | No step for signed session **without** ToS → `terms_required` |
| #4 inventories | Confirmed (unit); UI empty copy already exists | `node:test` on derive; optional seed-oracle fixture | No seed-shaped oracle; CI does not run `test:unit` |
| #5 abuse ungated HTML | Confirmed; “RLS alone” is false for ToS HTML | Same smoke as #3 (+ optional body absence on 302) | Anon 302 asserted; product-body absence not asserted |
| #6 feed catalog | Confirmed; current smoke hits the named anti-pattern | Smoke with **body** assert | Signed `/feed` only checks **status 200** |

Hot-spot dirs `src/`, `scripts/`, `supabase/migrations/` were likelihood evidence only; failure paths for these four risks sit in middleware, smoke, derive, and feed SSR — not a claim that migrations own the bugs.

## Detailed Findings

### Gate and ToS (#3)

- `PROTECTED_ROUTES` is the exact set `"/dashboard"`, `"/feed"`, `"/recipes"`, matched with `pathname.startsWith` ([src/middleware.ts:5](src/middleware.ts), [src/middleware.ts:19](src/middleware.ts)).
- On a protected path, when `locals.user` is null, this middleware returns redirect to `/auth/signin` and does not call `next()` ([src/middleware.ts:20-21](src/middleware.ts)).
- When a user exists, middleware loads `profiles.terms_version` and, if `hasAcceptedTerms(profile)` is false, redirects to `/auth/signin?error=terms_required` without signing out ([src/middleware.ts:28-39](src/middleware.ts)).
- `hasAcceptedTerms` is true only when `profile?.terms_version === "1"` ([src/lib/terms.ts:1-4](src/lib/terms.ts)).
- Feed and recipe detail pages do not re-check auth/ToS; they assume middleware already passed ([src/pages/feed/index.astro:11-26](src/pages/feed/index.astro) pattern; detail similarly loads client + slug).
- **Challenge “cookie = full access”:** on this path, a session cookie can yield `getUser()` while product HTML still requires the terms check ([src/middleware.ts:11-14](src/middleware.ts), [src/middleware.ts:38-39](src/middleware.ts)). Guidance stands.
- **Anti-pattern unit-only middleware:** gate behavior depends on request cookies + Supabase `getUser` + profiles round-trip; no middleware unit file exists under `src/`. Prefer extending smoke.

### Unauthorized product surface (#5)

- For anonymous requests to `/feed` and `/recipes/…`, middleware redirects before `next()`, so Astro page bodies for those routes are not rendered on the deny path inspected above ([src/middleware.ts:19-21](src/middleware.ts)).
- Recipe RLS (from archive/migrations inspection in this research pass) grants SELECT to `authenticated` with a permissive policy and revokes anon — so RLS can deny **anon Data API** reads but does **not** encode ToS. Signed-without-ToS can still be an authenticated JWT for DB purposes while HTML is middleware-gated. Challenge “RLS alone is enough” for HTML product access is **incorrect** for ToS; middleware is load-bearing for #3/#5 HTML.
- Smoke already asserts anon `302` + `Location` prefix `/auth/signin` for `/feed` and `/recipes/scrambled-eggs` ([scripts/smoke.mjs:108-113](scripts/smoke.mjs)).
- `request()` returns only `{ status, location }` — no response body ([scripts/smoke.mjs:58-73](scripts/smoke.mjs)). Optional hardening: assert redirect bodies omit recipe markers; not required if middleware short-circuit remains the contract under test.
- **Anti-pattern e2e-only-for-302:** unnecessary for anon 302; smoke already covers it without a browser.

### Inventories / derive (#4)

- Inventories are computed in `deriveInventories` and attached on the recipe detail DTO load path; the detail page passes DTO fields into UI without re-deriving (services + `RecipeInventories.astro` — empty lists render the copy `None required` at [src/components/RecipeInventories.astro:27](src/components/RecipeInventories.astro), [48](src/components/RecipeInventories.astro), [64](src/components/RecipeInventories.astro)).
- Existing unit suite: four `node:test` cases on fixture graphs — position order, field copy, unique/sorted tools/skills, empty arrays ([src/lib/services/derive-inventories.test.ts:75-160](src/lib/services/derive-inventories.test.ts)). Run via `npm run test:unit` ([package.json](package.json)).
- Oracle style: hand-written expected literals, not a second copy of `uniqueSorted`. Mild coupling to sort order/`localeCompare` remains.
- Gaps on this tree: fixtures are not seed-shaped; seeds in `supabase/seed.sql` (inspected via worker) use non-empty tools/skills, so empty UI is unit-only; smoke detail step does not assert inventory HTML ([scripts/smoke.mjs:127](scripts/smoke.mjs)).
- **Cheapest layer:** keep/extend **unit** for derive bugs. Thin HTML smoke for inventarze is not needed to close Phase 1 #4 unless the plan later requires wire proof. Seed-oracle unit (expected lists copied from seed edges/nodes, not from calling derive) is the next useful unit if #4 must cover catalog fidelity.
- **Challenge “UI list = derive OK”:** stands — do not treat SSR list presence as proof of derive correctness.

### Feed after sign-in (#6)

- After magic-link smoke path, signed `/feed` expects **status 200 only** ([scripts/smoke.mjs:126](scripts/smoke.mjs)).
- Feed SSR modes include `error` → “Feed unavailable” and `empty` → “No recipes yet” ([src/components/RecipeFeed.astro:14](src/components/RecipeFeed.astro), [23](src/components/RecipeFeed.astro)); both can still be HTTP 200 from the page route.
- Therefore current smoke matches the test-plan anti-pattern “Feed 200 = recipes exist” for risk #6.
- **Cheapest next test:** extend smoke so the signed `/feed` step reads response text and asserts presence of at least one `href` to `/recipes/` (or a known seed slug) and absence of the empty/error headings above — still integration/smoke, no Playwright.

### Test harness / stack corrections

- CI runs lint/build and the `smoke` job against preview; it does **not** invoke `npm run test:unit` on the inspected workflow (`.github/workflows/ci.yml` smoke job ~lines 27–59).
- Test-plan §4 “node:test → Vitest in Phase 1” is **not required** to close #3–#6 on this tree: extend smoke + keep `node:test`. Vitest remains optional DX; Playwright belongs to later phases (#1/#2).

## Code References

- `src/middleware.ts:5,19-40` — protected prefixes + anon/ToS redirects
- `src/lib/terms.ts:1-4` — `TERMS_VERSION` / `hasAcceptedTerms`
- `scripts/smoke.mjs:58-73,105-131` — HTTP-only smoke steps
- `src/lib/services/derive-inventories.test.ts:75-160` — unit coverage for #4
- `src/components/RecipeFeed.astro:14,23` — empty/error copy for #6 oracle
- `src/components/RecipeInventories.astro:27,48,64` — empty inventory copy
- `.github/workflows/ci.yml` — smoke required; unit not wired

## Architecture Insights

- Product HTML gate = Astro middleware (session + profile terms). RLS backs anon data denial for recipes; ToS is not in RLS.
- Smoke is the project’s integration harness: real preview + local Supabase + Admin `generateLink`, cookie jar, manual redirects.
- Derive is pure and already unit-tested; feed/detail are thin SSR consumers of services.

## Historical Context (from prior changes)

- Archive magic-link / feed / graph-detail plans introduced and extended `scripts/smoke.mjs` for auth → feed → detail status checks; they did not require body asserts for feed catalog (supported by current `smoke.mjs:126`).
- Archive recipe-graph-detail kept derive unit tests and warned not to re-derive in UI (aligned with current detail wiring).

## Related Research

- Not applicable for a new testing change; prior archive research under `context/archive/2026-10-*-*/research.md` covers product slices, not this QA rollout.

## Open Questions

- How to construct a **signed-without-ToS** jar in smoke (admin user without profile upsert vs clear `terms_version`) — implementation detail for `/10x-plan`, not blocking the layer choice.
- Whether Phase 1 should add a seed-oracle derive unit or only wire `test:unit` into CI for the existing file.
- Whether anon 302 needs a body-absence assert for #5 wording, or Location+status remains enough given middleware short-circuit.

## Guidance corrections for test-plan (carry-forward)

1. **#6:** Mark existing smoke as **insufficient** for the stated proof; cheapest layer stays smoke, but must assert body/catalog markers.
2. **#3:** Add explicit gap — signed−ToS denial not automated; keep smoke as layer.
3. **§4 Stack:** Do not treat Vitest as mandatory for Phase 1; `node:test` + smoke extension closes the phase risks.
4. Hot-spot dirs were not misleading for likelihood, but they are **not** failure anchors; real anchors are middleware/smoke/derive/feed as above.
