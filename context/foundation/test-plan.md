# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-11-26

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic visual diff that already catches
   the regression.
2. **User concerns are first-class evidence.** Risks anchored in "<the
   team is worried about X, and the failure would surface somewhere in
   <area>>" carry the same weight as PRD lines or hot-spot data.
3. **Risks are scenarios, not code locations.** This plan documents *what
   could fail* and *why we believe it's likely* — drawn from documents,
   interview, and codebase *signal* (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src/`, `scripts/`, `supabase/migrations/` (30d scan skipped — insufficient git history; likelihood from PRD/roadmap + interview). For Risk #1, migrations are weak signal; prefer auth pages, `scripts/`, and `supabase/config.toml`. For Risks #2/#4, `scripts/` and `migrations/` are weak failure-home signal (harness / schema only) — real homes are SSR detail + seed topology; do not invent Source file anchors.

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the *evidence that surfaced
this risk* — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| # | Risk (failure scenario) | Impact | Likelihood | Source (evidence — not anchor) |
|---|---|---|---|---|
| 1 | Po żądaniu magic linka użytkownik nie dostaje działającej sesji (martwy link, callback/origin poza allow-listą, brak cookie) | High | High | interview Q1, Q2; archive magic-link-and-terms; PRD FR-001 |
| 2 | Detail nie pokazuje czytelnego grafu (pusto, zwinięty do listy, giną równoległe joiny) | High | High | interview Q1; PRD FR-004 / Success Criteria; roadmap S-03 |
| 3 | Gate nie trzyma: anon lub bez ToS wchodzi na `/feed` / `/recipes`, albo signed+ToS dostaje redirect na sign-in | High | Medium | PRD Access Control + Guardrails; archive recipe-feed / recipe-graph-detail |
| 4 | Inventarze (składniki/ilości, tools, skills) na detail są puste lub niezgodne z grafem | High | Medium | PRD FR-005–007; archive recipe-graph-seed / recipe-graph-detail |
| 5 | Nadużycie: nieautoryzowany dostęp do gated product paths bez sesji/ToS | High | Medium | tech-stack.md has_auth; PRD Access Control (abuse lens) |
| 6 | Po udanym sign-in feed nie pokazuje katalogu (empty/error zamiast seedów) — US-01 urywa się przed grafem | Medium | Medium | PRD FR-003; roadmap S-02 |
| 7 | Pantry ownership leakage: użytkownik A czyta lub mutuje etykiety lodówki użytkownika B | High | Medium | PRD FR-008; roadmap M-2 S-04; change fridge-pantry-filter |
| 8 | Z niepustą lodówką feed źle soft-sortuje lub pokazuje złe / brakujące missing labels na kartach | High | Medium | PRD FR-009; roadmap M-2 S-04; change fridge-pantry-filter |

### Risk Response Guidance

| Risk | What would prove protection | Must challenge | Context `/10x-research` must ground | Likely cheapest layer | Anti-pattern to avoid |
|------|-----------------------------|----------------|--------------------------------------|-----------------------|-----------------------|
| #1 | Happy path: OTP (+ Admin `generateLink`, bez UI skrzynki) → POST callback → gated `/feed`; negatives: empty/garbage `token_hash` → error Location + `/feed` nadal 302 (brak half-login) | „Sprawdzenie Inbucket = auth działa”; delivery maila ≠ sesja | OTP → callback (session door) → cookie → gated; allow-list = Supabase config (`site_url` silent fallback), nie app module | rozszerzony smoke HTTP (Playwright nie wymagany do zamknięcia #1) | E2E na UI skrzynki; assert GoTrue error na bad `redirectTo`; happy-path bez dead-token |
| #2 | Na znanym seed slug (np. parallel join) widać stages + labeled edges + join markers; regresja „sama lista” pada | „200 na detail = graf OK” | SSR detail + kształty seedów (linear vs join) | smoke+ / rozszerzony smoke HTTP (Playwright nie wymagany gdy markery są widoczne w SSR) | Snapshot bez asercji na węzły/krawędzie |
| #3 | Anon → redirect sign-in; signed+ToS → 200; signed−ToS (np. strip profile) → redirect z `terms_required` — musi być zautomatyzowane w smoke, nie tylko ręczne | „Jest cookie = pełny dostęp” | gate routes + terms check | integration / smoke | Tylko unit middleware bez requestu; happy-path signed+ToS bez kroku signed−ToS |
| #4 | Dla seedu inventarze matchują kontrakt DTO (ilości, tools, skills; empty = jawny „none”); cienki smoke/UI wire gdy unit nie złapie SSR | „UI list = derive OK” bez niezależnej wyroczni | derive vs DTO vs to, co SSR pokazuje | unit (derive); cienki smoke/UI wire gdy unit nie złapie SSR | Lustro implementacji derive w teście |
| #5 | Request bez sesji do `/feed` i `/recipes/…` nie zwraca treści produktu | „RLS w DB wystarczy, middleware nieważny” | gate przed SSR body | integration / smoke | E2E logowania tylko po to, by sprawdzić 302 |
| #6 | Po sesji `/feed` → 200 **oraz** body z markerami katalogu (linki do detail); nie empty/error headings — status sam nie wystarczy | „Feed 200 = są przepisy” | list recipes + empty/error branches | integration / smoke | E2E całego US-01 tylko pod listę; asercja wyłącznie na status bez body/catalog |
| #7 | Sesja A nie czyta/mutuje pantry B (RLS + handler `getUser`); anon POST `/api/pantry/*` fail-closed | „UI ukrywa cudze = ownership OK” | pantry table policies + API auth fail-closed | unit/RLS spot-check + smoke auth on handlers | Tylko UI hide; service-role client w product path |
| #8 | Po add znanego labela (np. `Eggs`) signed `/feed` body ma `data-pantry-match` / `data-missing-count` + „To buy” / missing labels vs hand seed oracle; pusta lodówka → brak match markers, title→slug | „Feed 200 po add = match OK” | normalize + match/sort + SSR feed enrichment | unit (pantry-match); smoke wire po sesji | Snapshot całego HTML; lustro `matchPantryToRecipe` w smoke |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

| # | Phase name | Goal (one line) | Risks covered | Test types | Status | Change folder |
|---|---|---|---|---|---|---|
| 1 | Critical-path foundation | Runner + ochrona derive (#4) + gate/feed smoke (#3,#5,#6) | #3, #4, #5, #6 | unit, integration/smoke | complete | testing-critical-path-foundation |
| 2 | Auth session path | Sesja po magic-link/callback bez polegania na UI skrzynki (#1) | #1 | smoke+ | complete | testing-auth-session-path |
| 3 | Recipe graph UI | Render grafu na seedach (#2); inventarze w UI tylko jeśli unit nie wystarczy | #2, #4 | smoke+ | complete | testing-recipe-graph-ui |
| 4 | Quality-gates wiring | CI blokuje regresję: unit + smoke/e2e na PR | cross-cutting | gates | not started | — |
| 5 | Fridge pantry + matched feed | CRUD lodówki + soft-sort/missing na `/feed` (#7,#8) | #7, #8 | unit, smoke | in progress | fridge-pantry-filter |

## 4. Stack

The classic test base for this project. AI-native tools (if any) carry a
`checked:` date so future readers can see which lines need re-verification.

| Layer | Tool | Version | Notes |
|-------|------|---------|-------|
| unit | node:test | present | Derive inventories (#4) + pantry match/sort (#8); `npm run test:unit`; CI `ci` job. Vitest = optional DX only — **not** required to close Phase 1 risks |
| integration / smoke | `scripts/smoke.mjs` | present | Auth/gate/feed/detail/pantry-match HTTP; CI już odpala smoke |
| e2e | Playwright | none yet | Risk #1/#2 closed with smoke+ (Phase 2–3); Playwright only if a later phase needs client-only browser UX |
| accessibility | none yet | — | nie w tym rolloutcie; re-evaluate if a later phase requires a11y tree proof |
| AI-native | none | n/a | nie rekomendowane ponad deterministyczny sygnał |

**Stack grounding tools (current session):**
- Docs: Context7 (`/withastro/docs` testing Vitest+Playwright; `/websites/playwright_dev`) — checked: 2026-11-25
- Search: Exa.ai available — not used for stack pick; checked: 2026-11-25
- Runtime/browser: no Playwright MCP in session — not used; checked: 2026-11-25
- Provider/platform: Cloudflare/Supabase in project; no session MCP for quality gates — not used; checked: 2026-11-25

## 5. Quality Gates

| Gate | Where | Required? | Catches |
|------|-------|-----------|---------|
| lint | local + CI | required | syntactic drift |
| unit | local + CI | required after §3 Phase 1 | derive / logic regressions (#4) |
| smoke (integration HTTP) | local + CI | required (already); extend in Phase 1–3 + pantry (#7/#8 via fridge-pantry-filter) | gate, feed, auth session, graph detail, pantry match body (#1,#2,#3,#5,#6,#8); thin #4 wire when needed |
| e2e on critical flows | CI on PR | optional until a phase adds real browser UX | graph #2 closed by smoke+ body markers (Phase 3); Playwright not required for SSR-visible stages/edges/joins |
| pre-prod smoke | between merge + prod | optional | environment-specific failures |

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- **When**: inventory / DTO logic (derive from graph nodes+edges → ingredients, tools, skills). Prefer unit over UI or smoke for pure transforms (#4). Also pantry normalize/match/sort pure helpers (#8).
- **Runner**: `node:test` via `npm run test:unit` (includes `derive-inventories.test.ts` and `pantry-match.test.ts`). Do not add Vitest just to close Phase 1 risks (optional DX later).
- **Oracle**: hand-transcribe expected literals from seed/fixtures (labels, amounts, units, notes, positions; tools/skills as explicit sorted unions). Empty inventories = assert `[]` (explicit none). Never call the SUT to build the expected value (no implementation mirror).
- **CI**: the `ci` job runs `npm run test:unit`; keep that wired when adding cases under the same runner.
- **Reference**: existing derive inventory suite and pantry-match suite under `src/lib/services/` (scrambled-eggs seed oracle + empty `[]` case; Eggs normalize / remis sort).

### 6.2 Adding an integration / smoke check

- **Entry**: `npm run smoke` → `scripts/smoke.mjs` (live `BASE_URL` + Supabase Admin env for magic-link without mailbox).
- **Anon gate (#5)**: GET gated path → `302` + `Location` toward sign-in. No e2e; no body read required for denial.
- **Signed+ToS feed (#6)**: after session, GET `/feed` with `readBody: true` → `200` and body includes catalog markers (e.g. `href="/recipes/"`); exclude empty/error headings (`Feed unavailable`, `No recipes yet`). Status alone is not enough.
- **Signed−ToS (#3)**: after a valid session, strip the profile (Admin) then GET `/feed` → redirect with `terms_required`. Automate this step; do not leave it manual-only.
- **Pantry + matched feed (#8)**: after signed catalog feed, POST `/api/pantry/add` form `label=Eggs` → `302` `/feed`; GET `/feed` `readBody: true` → `data-pantry-match` / `data-missing-count` + „To buy” / missing labels vs hand seed oracle; optional POST `/api/pantry/delete` cleanup then assert match markers gone. Prefer stable data attributes / copy over full HTML snapshots.
- Prefer extending smoke for new gate/feed/auth-session/graph-detail/pantry HTTP assertions (incl. SSR body markers) over Playwright unless client-only browser UX is required (§6.3; §6.4).

### 6.3 Adding an e2e test / auth-session smoke+ / graph-detail smoke+

Risk #1 (magic-link session) and Risk #2 (recipe graph on detail) do **not** require Playwright when the evidence is SSR-visible HTTP body markers. Prefer extending `scripts/smoke.mjs` over e2e unless client-only browser UX is the failure surface.

- **When (Risk #1)**: prove OTP → callback → gated session without mailbox UI; prove dead tokens do not open product.
- **Happy path (auth)**: OTP request (pending-terms cookie → `/auth/check-email`) + Admin `generateLink` + POST `/auth/callback` with `hashed_token` → 302 `/feed`; signed `/feed` 200 + catalog body markers. Delivery ≠ session — never scrape Inbucket/Mailpit.
- **Dead-token negatives**: POST `/auth/callback` with empty/missing `token_hash` and with garbage `token_hash` → 302 + error Location (prefix `/auth/signin?error=`); same jar `GET /feed` still 302 `/auth/signin` (no half-login). Place these **before** the happy-path OTP steps on the shared jar.
- **Do not** assert GoTrue / Admin API error on bad `redirectTo` / `emailRedirectTo` — platform silently falls back to `site_url`. Allow-list lives in Supabase config, not app code.
- **Never** automate Inbucket/Mailpit UI for session proof.
- **When (Risk #2)**: prove parallel-join graph render on a known seed — stages + labeled edges + join markers — not status alone.
- **Graph detail smoke+ (#2)**: signed `GET /recipes/<parallel-join-slug>` with `readBody: true` → `200` and body includes stage labels, labeled join edges, and join markers (`data-parallel-join`, `data-join-cue`). Challenge „200 na detail = graf OK” — status without node/edge asserts is insufficient. Prefer `weeknight-pasta` (parallel stage→stage join); do **not** use `scrambled-eggs` as the join oracle (linear / ingredient multi-in — excluded from parallel-join). Avoid snapshot without node/edge asserts.
- **Inventory SSR wire (#4, thin)**: on the same signed detail body, assert inventory labels / „None required” against a **hand** seed oracle — never call `deriveInventories` (or any SUT) inside the smoke to build expected values. Unit remains primary for derive math; this smoke only closes SSR wiring unit cannot catch.
- **Playwright**: still none for #1/#2 when markers are SSR HTML. Introduce only if a later phase needs client-only UX (e.g. amount toggle); Astro docs: `webServer` + `npm run preview`, baseURL `:4321`.
- **Reference**: dead-token + no-mailbox Admin steps and weeknight-pasta graph/inventory body asserts in `scripts/smoke.mjs`; CI keeps mailpit for OTP *request* only.

### 6.4 Adding a test for a new gated page

- **Test type**: integration/smoke preferred over e2e for new gated product paths (including recipe detail).
- **Anon**: assert `302` + `Location` (sign-in). Body not required for ungated-denial (#5).
- **Signed+ToS**: assert `200`; for list/catalog pages also assert body markers / not empty-error copy (#6). For recipe **detail** graph (#2), also assert stages + labeled edges + join markers on a parallel-join seed (`readBody: true`) — see §6.3; status alone is not enough.
- **Signed−ToS**: assert redirect with `terms_required` (profile strip or equivalent) — automate in smoke (#3).
- **When to add e2e instead**: only if failure requires full browser session/cookie UX or client-only interaction beyond HTTP status + Location + SSR body markers.

### 6.5 Per-rollout-phase notes

- **2026-11-25 — §3 Phase 1 (Critical-path foundation):** shipped `node:test` derive seed-oracle + empty `[]` (`npm run test:unit` in CI); smoke patterns for anon 302, signed+ToS feed body/catalog, and signed−ToS `terms_required`. Vitest not introduced.
- **2026-11-25 — §3 Phase 2 (Auth session path):** shipped Risk #1 smoke+ — empty/garbage `token_hash` callback negatives (error Location + `/feed` still 302) then OTP + Admin `generateLink` → gated `/feed` without mailbox UI. Playwright not introduced; do not assert API error on bad `redirectTo` (silent `site_url` fallback). Patterns in §6.3.
- **2026-11-26 — §3 Phase 3 (Recipe graph UI):** shipped Risk #2/#4 smoke+ patterns without Playwright — signed `GET /recipes/weeknight-pasta` with `readBody: true` asserts stages, labeled join edges, `data-parallel-join` / `data-join-cue`, plus hand-oracle inventory body markers (no derive-in-test). Playwright remains deferred unless client-only UX is in scope. Patterns in §6.3.
- **2026-11-26 — §3 Phase 5 (Fridge pantry + matched feed):** Risks #7/#8 via `fridge-pantry-filter` — unit `pantry-match.test.ts` in `npm run test:unit`; smoke after session POSTs pantry add `Eggs`, asserts feed `data-pantry-match` / `data-missing-count` + „To buy” / missing labels, then delete cleanup restores untargeted feed. Ownership (#7) stays RLS + handler fail-closed (manual/RLS spot-check); smoke proves signed CRUD + match wire, not cross-user leakage. Patterns in §6.2.

## 7. What We Deliberately Don't Test

Exclusions agreed during the rollout (Phase 2 interview, Q5). Future
contributors should respect these unless the underlying assumption changes.

- **Q5 skipped** — no explicit exclusions from interview. Default negative space from PRD Non-Goals / challenger:
  - **Inbucket / UI skrzynki mailowej** — delivery maila jest zewnętrzna; sesję weryfikujemy przez callback/Admin `generateLink` (risk #1 guidance). Re-evaluate jeśli produkt wymaga dowodu „mail w skrzynce”.
  - **Parkowane non-goals** (free-text search, social, OAuth, favorites) — poza MVP. **FR-008/009 pantry + feed match** covered as Risks #7/#8 (§2) and §3 Phase 5 (`fridge-pantry-filter`) — no longer parked.
  - **Placeholder marketing / `/terms` copy** — nie chroni top risks. Re-evaluate jeśli terms stanie się flow re-accept.

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-11-26
- Stack versions last verified: 2026-11-26
- AI-native tool references last verified: 2026-11-25

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
