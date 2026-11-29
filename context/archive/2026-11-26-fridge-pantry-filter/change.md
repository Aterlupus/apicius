---
change_id: fridge-pantry-filter
title: Manage fridge items and filter the feed by pantry match
status: archived
created: 2026-11-26
updated: 2026-11-29
archived_at: 2026-11-29T11:18:00Z
---

## Notes

user can manage fridge items and filter feed by what they have

### Implementation addendum

- Fridge UI is tag chips with add + delete (X). Rename-in-place was dropped;
  `POST /api/pantry/update` remains for later. Progress 2.3 title still says rename.
- Pantry APIs keep form POST + redirect; they also accept `Accept: application/json`
  for the feed island (then reload `/feed` so SSR match/sort stays in sync).
