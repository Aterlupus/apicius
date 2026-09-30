---
bootstrapped_at: 2026-09-28T20:15:44Z
starter_id: 10x-astro-starter
starter_name: 10x Astro Starter (Astro + Supabase + Cloudflare)
project_name: apicius
language_family: js
package_manager: npm
cwd_strategy: git-clone
bootstrapper_confidence: first-class
phase_3_status: ok
audit_command: npm audit --json
---

## Hand-off

```yaml
starter_id: 10x-astro-starter
package_manager: npm
project_name: apicius
hints:
  language_family: js
  team_size: solo
  deployment_target: cloudflare-pages
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: first-class
  path_taken: standard
  quality_override: false
  self_check_answers: null
  has_auth: true
  has_payments: false
  has_realtime: false
  has_ai: false
  has_background_jobs: false
```

## Why this stack

Apicius is a small-scale web MVP (3 weeks after-hours) with magic-link auth and a recipe-as-graph UI. TypeScript was locked as the language family; the vetted `(web, js)` default — Astro + React islands + Supabase + Cloudflare — was taken on the standard path. It ships auth, Postgres, and edge deploy without custom wiring, which fits solo delivery and the short timeline. Feature flags record auth in scope; payments, realtime, AI, and background jobs stay out. Deploy target is Cloudflare Pages with GitHub Actions auto-deploy on merge to main. Bootstrapper confidence is first-class.

## Pre-scaffold verification

| Signal             | Value                                                              | Severity | Notes                                              |
| ------------------ | ------------------------------------------------------------------ | -------- | -------------------------------------------------- |
| npm package        | not run                                                            | —        | cmd_template is `git clone`; npm package check skipped |
| GitHub repo        | przeprogramowani/10x-astro-starter last pushed 2026-09-12T21:16:08Z | fresh    | from card.docs_url via `gh api` after auth upgrade |

## Scaffold log

**Resolved invocation**: `git clone https://github.com/przeprogramowani/10x-astro-starter .bootstrap-scaffold && cd .bootstrap-scaffold && npm install`
**Strategy**: git-clone
**Exit code**: 0
**Files moved**: 30769 (includes `node_modules/`; ~63 non-`node_modules` project files in tree after merge)
**Conflicts (.scaffold siblings)**: none
**.gitignore handling**: append-merged
**.bootstrap-scaffold cleanup**: deleted
**Notes**: Upstream `.git/` removed before move-up. Existing project `.git/` and `context/` preserved. npm install printed EBADENGINE warnings for `astro-eslint-parser` / `eslint-plugin-astro` (required Node `^22.22.3 \|\| ^24.16.0 \|\| >=26.3.0`; local Node `v24.5.0`) — non-blocking.

## Post-scaffold audit

**Tool**: npm audit --json
**Summary**: 0 CRITICAL, 0 HIGH, 0 MODERATE, 0 LOW
**Direct vs transitive**: not distinguished (zero advisories); dependency counts — prod 377 / dev 269 / total 804 (npm metadata)

#### CRITICAL findings

none

#### HIGH findings

none

#### MODERATE findings

none

#### LOW / INFO findings

none

## Hints recorded but not acted on

| Hint                       | Value                |
| -------------------------- | -------------------- |
| bootstrapper_confidence    | first-class          |
| quality_override           | false                |
| path_taken                 | standard             |
| self_check_answers         | null                 |
| team_size                  | solo                 |
| deployment_target          | cloudflare-pages     |
| ci_provider                | github-actions       |
| ci_default_flow            | auto-deploy-on-merge |
| has_auth                   | true                 |
| has_payments               | false                |
| has_realtime               | false                |
| has_ai                     | false                |
| has_background_jobs        | false                |

## Next steps

Next: a future skill will set up agent context (CLAUDE.md, AGENTS.md). For now, your project is scaffolded and verified — happy hacking.

Useful manual steps in the meantime:
- `git init` (if you have not already) to start your own repo history.
- Review any `.scaffold` siblings the conflict policy created and decide which version of each file to keep.
- Address audit findings per your project's risk tolerance — the full breakdown is in this log.
