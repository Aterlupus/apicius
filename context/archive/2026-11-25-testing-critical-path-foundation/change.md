---
change_id: testing-critical-path-foundation
title: Critical-path test foundation for gate, derive, and feed
status: archived
created: 2026-11-25
updated: 2026-11-25
archived_at: 2026-11-25T21:51:00Z
---

## Notes

Open a change folder for rollout Phase 1 of context/foundation/test-plan.md: "Critical-path foundation".
Risks covered: #3 (gate), #4 (inventories/derive), #5 (unauthorized gated access), #6 (feed after sign-in). Test types planned: unit, integration/smoke.
Risk response intent: #3 prove anon redirect vs signed+ToS 200 and no product without ToS; #4 prove seed inventories match DTO contract (empty = explicit none); #5 prove unauthenticated /feed and /recipes return no product content; #6 prove signed /feed shows >=1 seed with detail link.
After creating the folder, follow the downstream continuation rule.
