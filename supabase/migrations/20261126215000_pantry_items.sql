-- Pantry: per-user label-only items with full CRUD owner RLS.

create table public.pantry_items (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One logical label per user after trim + case-fold (Postgres lower/trim).
create unique index pantry_items_user_id_label_norm_key
  on public.pantry_items (user_id, (lower(trim(label))));

create index pantry_items_user_id_idx on public.pantry_items (user_id);

revoke all on table public.pantry_items from anon, authenticated;

grant select, insert, update, delete on table public.pantry_items to authenticated;

alter table public.pantry_items enable row level security;

create policy "pantry_items_select_own"
  on public.pantry_items
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "pantry_items_insert_own"
  on public.pantry_items
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "pantry_items_update_own"
  on public.pantry_items
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "pantry_items_delete_own"
  on public.pantry_items
  for delete
  to authenticated
  using (user_id = auth.uid());
