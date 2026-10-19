# Review follow-ups: recipe-feed

From `reviews/impl-review.md` (2026-10-17).

## Carry into recipe-graph-detail (S-03)

- When opening `/10x-new recipe-graph-detail` / `/10x-plan`, require gating `/recipes` (or the detail path) via `PROTECTED_ROUTES` (or equivalent). Feed cards already link to `/recipes/<slug>`; those URLs must not stay ungated once the detail page exists.
- Roadmap S-03 **Blockers** already records this handoff.
