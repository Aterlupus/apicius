---
project: apicius
researched_at: 2026-10-01
recommended_platform: Cloudflare Workers
runner_up: Vercel
context_type: mvp
tech_stack:
  language: TypeScript
  framework: Astro 7 + React islands
  runtime: Cloudflare Workers (workerd) via @astrojs/cloudflare
---

## Recommendation

**Deploy on Cloudflare Workers.**

Astro 7 SSR + React islands maps cleanly to `@astrojs/cloudflare` on Workers with Static Assets (GA). Interview constraints favor global edge latency and DX over co-located data or AWS familiarity; external Supabase is acceptable. Scoring put Cloudflare first on CLI-first ops (`wrangler`), agent-readable docs (`llms.txt` + MCP), and edge reach — with Vercel as the closest Node-runtime alternative if workerd friction becomes blocking.

## Platform Comparison

| Platform | CLI-first | Managed/Serverless | Agent-readable docs | Stable deploy API | MCP / Integration | Notes |
|---|---|---|---|---|---|---|
| Cloudflare Workers | Pass | Pass | Pass | Pass | Pass | Edge-native; workerd ≠ Node; free 10 ms CPU caveat |
| Vercel | Pass | Pass | Pass | Pass | Partial (MCP beta; Instant Rollback public beta, checked 2026-10-01) | Full Node + Fluid compute; strong DX |
| Netlify | Partial | Pass | Pass | Pass | Pass | Credit metering risky for SSR; rollback weaker in CLI |
| Fly.io | Pass | Pass | Pass | Pass | Pass | Multi-region Machines; no lasting free tier (~$6–15/mo) |
| Railway | Partial | Pass | Pass | Partial | Pass | Always-on Node; 4 compute regions; rollback often dashboard |
| Render | Partial | Pass | Pass | Partial | Pass (Docs MCP experimental, 2026-10-01) | Single-region SSR origin; free tier spins down |

Hard filters: none applied (no persistent-process requirement; all candidates support TypeScript/Astro). Soft weights: DX over cost; global edge preferred; external providers OK; AWS familiarity does not favor any shortlisted option (Cloudflare familiarity is minimal).

### Shortlisted Platforms

#### 1. Cloudflare Workers (Recommended)

Wins on global edge, Wrangler loop (deploy / rollback / tail), first-class Astro Workers path, free/paid-$5 runway at MVP traffic, and GA MCP + `llms.txt`. Main cost is workerd compatibility and free-tier CPU limits — accepted and registered below.

#### 2. Vercel

Runner-up: same serverless/SSR product shape with full Node (lower runtime risk), excellent preview DX, Hobby free tier. Trails on MCP/rollback maturity (beta surfaces) and less automatic edge SSR than Workers without Pro multi-region.

#### 3. Fly.io

Strong when preferring AWS-like containers and true multi-region Machines + WebSockets later. Loses for this MVP on always-on cost, cold starts if `auto_stop` is enabled, and more ops surface than needed for request/response Astro + Supabase.

## Anti-Bias Cross-Check: Cloudflare Workers

### Devil's Advocate — Weaknesses

1. **workerd ≠ Node** — npm packages needing full Node/`process` or native addons fail or need `nodejs_compat` / adapter flags; Astro middleware has known edge cases on Workers.
2. **Free tier 10 ms CPU / invocation** — SSR + Supabase auth cookies + recipe graph pages can exceed the free CPU budget; Paid ($5/mo) may be required sooner than marketing suggests.
3. **Pages vs Workers path confusion** — docs and older starters still say Pages; `@astrojs/cloudflare` v13+ targets Workers + Static Assets. Wrong path wastes MVP time.
4. **Familiarity gap** — more practical experience with AWS than Cloudflare; wrangler/workerd mental model is a learning tax on a 3-week after-hours budget.
5. **Edge app + regional Supabase** — global CDN does not make Postgres global; cross-region auth/DB latency remains.

### Pre-Mortem — How This Could Fail

The team picked Cloudflare for edge and a free tier. Early `wrangler deploy` looked fine. Auth middleware then returned broken responses under workerd; evenings vanished into `nodejs_compat` and process-flag fixes. Preview traffic and heavier graph pages hit free CPU or daily request limits, surfacing as flaky 5xx. Docs still mixed Pages and Workers, so CI followed a legacy Pages recipe. Users far from the Supabase region saw slow feeds despite “global” Workers. Six months later the team either paid for Workers Paid and ongoing runtime debugging, or migrated to Node on Vercel/Fly — paying the platform switch cost twice.

### Unknown Unknowns

- Canonical MVP target is **Workers + Static Assets**, not Cloudflare Pages (tech-stack hint still says Pages — treat as outdated relative to adapter v14).
- With `@astrojs/cloudflare` v14 + Astro 7, **`npm run dev` / `astro dev` is the local path** (Cloudflare Vite plugin / workerd fidelity). Separate `wrangler dev` is not the primary day-to-day loop.
- Prerender may run in workerd by default; full Node prerender needs explicit adapter/`prerenderEnvironment` configuration if build steps assume Node APIs.
- `wrangler tail` is request-scoped, not a full APM — SSR debugging is thinner than on Node hosts.
- Legacy KV REST APIs are deprecated/removing around mid–late October 2026 — irrelevant unless old tutorials are copied.

## Operational Story

- **Preview deploys**: Prefer Workers Builds / Git-integrated previews or `wrangler versions upload` + versioned URLs; protect non-public previews with Cloudflare Access if the app exposes auth flows. Fork PRs need account/CI secrets to build.
- **Secrets**: Production secrets via `npx wrangler secret put SUPABASE_URL` / `SUPABASE_KEY` (Workers Secrets). Local: `.dev.vars` (gitignored). Do not commit dashboard tokens; rotate by putting a new secret value and redeploying if the Worker caches env at deploy time.
- **Rollback**: `npx wrangler rollback [VERSION_ID]` (last ~100 versions). App code reverts in seconds–minutes; Supabase schema migrations do **not** roll back with the Worker — migrate expand/contract carefully.
- **Approval (human)**: First production publish, custom domain/DNS, billing upgrade to Workers Paid, secret rotation of production Supabase keys, destructive DB changes. Agent may: build, deploy to preview/non-prod, tail logs, open PRs.
- **Logs**: Live path = `npx wrangler tail` (agent runbook: `.cursor/skills/workers-logs/SKILL.md`). Prerequisites: `wrangler whoami` on the account that owns Worker `name` from `wrangler.jsonc`, scope `workers_tail`. `observability.enabled` in config enables Cloudflare collection; dashboard/MCP Observability is optional and may need separate auth — do not block on it. Reproduce POSTs with same-origin `Origin`/`Referer` (Astro CSRF). CI logs stay in GitHub Actions. Prefer CLI over scraping the UI.

## Risk Register

| Risk | Source | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| workerd incompatibility (middleware/deps) | Devil's advocate | M | H | Keep `nodejs_compat`; smoke-test auth on `astro preview` / deployed Worker early; pin known-good adapter flags |
| Free-tier 10 ms CPU exceeded on SSR | Devil's advocate / Research | M | M | Measure with `wrangler tail`; budget Workers Paid ($5) before launch if pages are CPU-heavy |
| Pages vs Workers wrong deploy path | Devil's advocate / Unknown unknowns | M | H | Deploy only via Workers + `wrangler.jsonc` already in repo (`main`: `@astrojs/cloudflare/entrypoints/server`); ignore Pages-only tutorials |
| Onboarding slower than AWS muscle memory | Devil's advocate | M | M | Use Cloudflare docs MCP + `llms.txt`; keep Getting Started short; don't invent custom Docker |
| Global users × single-region Supabase latency | Devil's advocate / Pre-mortem | M | M | Place Supabase near primary audience; keep SSR payloads lean; revisit only if PRD scale grows |
| Docs/agent confusion from outdated Pages hint in tech-stack | Unknown unknowns | L | M | This file supersedes Pages as deploy target; update tech-stack hint when convenient |
| KV/tutorial bitrot (deprecated REST) | Research finding | L | L | Don't add KV unless needed; follow current Workers bindings docs |

## Getting Started

Verified against this repo's pinned stack: **Astro `^7.3.2`**, **`@astrojs/cloudflare` `^14.3.1`**, **wrangler `^4.131.1`**, existing `wrangler.jsonc` + `adapter: cloudflare()`.

1. Put server secrets in `.dev.vars` (same keys as `astro.config.mjs` env schema: `SUPABASE_URL`, `SUPABASE_KEY`). Do not commit that file.
2. Local loop: `npm run dev` — Astro 7 + Cloudflare adapter v14 provides Workers-oriented local fidelity; do **not** treat a separate `wrangler dev` as required for day-to-day work.
3. Production-shaped check: `npm run build` then `npm run preview` (or deploy a preview Worker) and run `npm run smoke` against the URL.
4. First cloud deploy: `npx wrangler login` → `npx wrangler deploy` → `npx wrangler secret put SUPABASE_URL` and `npx wrangler secret put SUPABASE_KEY`.
5. If SSR CPU or daily free limits bite under real pages, upgrade to **Workers Paid** before launch rather than fighting the free CPU cap.

## Out of Scope

The following were not evaluated in this research:
- Docker image configuration
- CI/CD pipeline setup
- Production-scale architecture (multi-region, HA, DR)
