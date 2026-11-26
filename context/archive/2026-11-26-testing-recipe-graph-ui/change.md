---
change_id: testing-recipe-graph-ui
title: Recipe graph UI e2e for stages, edges, and inventory display
status: archived
created: 2026-11-26
updated: 2026-11-26
archived_at: 2026-11-26T20:11:11Z
---

## Notes

Open a change folder for rollout Phase 3 of context/foundation/test-plan.md: "Recipe graph UI".
Risks covered: #2 (Detail nie pokazuje czytelnego grafu — pusto, zwinięty do listy, giną równoległe joiny), #4 (Inventarze na detail puste lub niezgodne z grafem — UI only if unit insufficient).
Test types planned: e2e.
Risk response intent:
- #2: prove stages + labeled edges on a known seed slug (e.g. parallel join); regression "list-only" must fail; challenge "200 on detail = graph OK"; avoid snapshot without node/edge assertions.
- #4: prove inventories match DTO contract in UI only if unit derive cannot catch SSR gaps; challenge "UI list = derive OK" without independent oracle; avoid implementation-mirror of derive in the test.
  After creating the folder, follow the downstream continuation rule.
