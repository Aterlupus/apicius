-- Recipe graph schema: recipes + nodes + edges with authenticated read-only RLS.
-- Surrogate key: integer `id` (identity). Public/stable key: `uuid`.

create table public.recipes (
  id bigint generated always as identity primary key,
  uuid uuid not null default gen_random_uuid(),
  slug text not null,
  title text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipes_uuid_key unique (uuid),
  constraint recipes_slug_key unique (slug)
);

create table public.recipe_nodes (
  id bigint generated always as identity primary key,
  uuid uuid not null default gen_random_uuid(),
  recipe_id bigint not null references public.recipes (id) on delete cascade,
  type text not null,
  label text not null,
  amount numeric,
  unit text,
  note text,
  position int not null,
  constraint recipe_nodes_uuid_key unique (uuid),
  constraint recipe_nodes_type_check check (type in ('ingredient', 'stage')),
  constraint recipe_nodes_recipe_id_position_key unique (recipe_id, position),
  -- Enables composite FKs from recipe_edges to enforce same-recipe node refs
  constraint recipe_nodes_id_recipe_id_key unique (id, recipe_id)
);

create table public.recipe_edges (
  id bigint generated always as identity primary key,
  uuid uuid not null default gen_random_uuid(),
  recipe_id bigint not null references public.recipes (id) on delete cascade,
  from_node_id bigint not null,
  to_node_id bigint not null,
  label text not null,
  tools text[] not null default '{}'::text[],
  skills text[] not null default '{}'::text[],
  position int not null,
  constraint recipe_edges_uuid_key unique (uuid),
  constraint recipe_edges_from_node_same_recipe_fkey
    foreign key (from_node_id, recipe_id)
    references public.recipe_nodes (id, recipe_id),
  constraint recipe_edges_to_node_same_recipe_fkey
    foreign key (to_node_id, recipe_id)
    references public.recipe_nodes (id, recipe_id),
  constraint recipe_edges_recipe_id_position_key unique (recipe_id, position)
);

create index recipe_nodes_recipe_id_idx on public.recipe_nodes (recipe_id);
create index recipe_edges_recipe_id_idx on public.recipe_edges (recipe_id);

-- Client roles: SELECT only for authenticated; no writes via Data API.
revoke all on table public.recipes from anon, authenticated;
revoke all on table public.recipe_nodes from anon, authenticated;
revoke all on table public.recipe_edges from anon, authenticated;

grant select on table public.recipes to authenticated;
grant select on table public.recipe_nodes to authenticated;
grant select on table public.recipe_edges to authenticated;

alter table public.recipes enable row level security;
alter table public.recipe_nodes enable row level security;
alter table public.recipe_edges enable row level security;

create policy "recipes_select_authenticated"
  on public.recipes
  for select
  to authenticated
  using (true);

create policy "recipe_nodes_select_authenticated"
  on public.recipe_nodes
  for select
  to authenticated
  using (true);

create policy "recipe_edges_select_authenticated"
  on public.recipe_edges
  for select
  to authenticated
  using (true);
