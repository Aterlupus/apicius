---
change_id: testing-auth-session-path
title: Auth session path tests for magic-link without mailbox UI
status: archived
created: 2026-11-25
updated: 2026-11-25
archived_at: 2026-11-25T22:42:25Z
---

## Notes

Open a change folder for rollout Phase 2 of context/foundation/test-plan.md: "Auth session path".
Risks covered: #1 (Po żądaniu magic linka użytkownik nie dostaje działającej sesji — martwy link, callback/origin poza allow-listą, brak cookie). Test types planned: e2e (lub smoke+).
Risk response intent: #1 prove that after OTP request (and a CI path without mailbox UI) callback sets a session and lands on gated product; bad redirect/origin → explicit failure, not half-login; challenge “checking Inbucket = auth works” (mail delivery ≠ session); avoid e2e on mailbox UI and happy-path-only without bad origin.
After creating the folder, follow the downstream continuation rule.
