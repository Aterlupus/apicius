---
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
---

## Why this stack

Apicius is a small-scale web MVP (3 weeks after-hours) with magic-link auth and a recipe-as-graph UI. TypeScript was locked as the language family; the vetted `(web, js)` default — Astro + React islands + Supabase + Cloudflare — was taken on the standard path. It ships auth, Postgres, and edge deploy without custom wiring, which fits solo delivery and the short timeline. Feature flags record auth in scope; payments, realtime, AI, and background jobs stay out. Deploy target is Cloudflare Pages with GitHub Actions auto-deploy on merge to main. Bootstrapper confidence is first-class.
