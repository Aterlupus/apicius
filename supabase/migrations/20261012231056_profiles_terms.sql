-- Profiles: terms acceptance per auth user for gated access enforcement.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  terms_accepted_at timestamptz not null,
  terms_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Client roles: own-row SELECT / INSERT / UPDATE; no delete for MVP.
revoke all on table public.profiles from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
