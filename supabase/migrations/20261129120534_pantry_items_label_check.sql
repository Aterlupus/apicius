-- Align DB with API Zod: non-empty trimmed label, max 100 chars.
alter table public.pantry_items
  add constraint pantry_items_label_len_check
  check (char_length(trim(label)) between 1 and 100);
