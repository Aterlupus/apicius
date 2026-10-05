-- Recipe catalog seed (F-01 / recipe-graph-seed Phase 3).
-- Stable slugs: scrambled-eggs, weeknight-pasta, garlic-butter-toast.
-- Identity PKs are resolved via CTE RETURNING + position joins (never hardcoded).

-- =============================================================================
-- 1. scrambled-eggs — linear chain (ingredients → stage → plate)
-- Shape: eggs → whisked eggs → cooked eggs → plated eggs
-- =============================================================================
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'scrambled-eggs',
    'Scrambled Eggs',
    'A quick linear breakfast: whisk, soft-scramble, and plate.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (
    recipe_id, type, label, amount, unit, note, position
  )
  select
    r.id,
    v.type,
    v.label,
    v.amount,
    v.unit,
    v.note,
    v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Eggs'::text, 3::numeric, 'pcs'::text, 'Room temperature if possible'::text, 0),
      ('ingredient'::text, 'Butter'::text, 15::numeric, 'g'::text, null::text, 1),
      ('ingredient'::text, 'Salt'::text, 1::numeric, 'pinch'::text, null::text, 2),
      ('stage'::text, 'Whisked eggs'::text, null::numeric, null::text, null::text, 3),
      ('stage'::text, 'Cooked eggs'::text, null::numeric, null::text, 'Soft curds, slightly glossy'::text, 4),
      ('stage'::text, 'Plated eggs'::text, null::numeric, null::text, null::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (
    recipe_id, from_node_id, to_node_id, label, tools, skills, position
  )
  select
    n_from.recipe_id,
    n_from.id,
    n_to.id,
    e.label,
    e.tools,
    e.skills,
    e.position
  from (
    values
      -- eggs → whisked eggs
      (0, 3, 'Crack and whisk'::text, array['bowl', 'whisk']::text[], array['whisk']::text[], 0),
      -- butter → cooked eggs (heat fat in pan)
      (1, 4, 'Melt in pan'::text, array['nonstick pan']::text[], array[]::text[], 1),
      -- salt → whisked eggs
      (2, 3, 'Season'::text, array[]::text[], array[]::text[], 2),
      -- whisked eggs → cooked eggs
      (3, 4, 'Soft scramble'::text, array['spatula']::text[], array['scramble']::text[], 3),
      -- cooked eggs → plated
      (4, 5, 'Plate'::text, array['plate']::text[], array[]::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- =============================================================================
-- 2. weeknight-pasta — intermediate stages + parallel join
-- Shape:
--   spaghetti ──boil──→ cooked pasta ────────┐
--                                            ├──→ plated pasta
--   oil/garlic/tomatoes ──→ tomato sauce ────┘
-- =============================================================================
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'weeknight-pasta',
    'Weeknight Tomato Pasta',
    'Boil pasta while a quick tomato sauce simmers; toss together to serve.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (
    recipe_id, type, label, amount, unit, note, position
  )
  select
    r.id,
    v.type,
    v.label,
    v.amount,
    v.unit,
    v.note,
    v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Spaghetti'::text, 200::numeric, 'g'::text, 'Dried'::text, 0),
      ('ingredient'::text, 'Olive oil'::text, 2::numeric, 'tbsp'::text, null::text, 1),
      ('ingredient'::text, 'Garlic'::text, 2::numeric, 'cloves'::text, 'Thinly sliced'::text, 2),
      ('ingredient'::text, 'Canned tomatoes'::text, 400::numeric, 'g'::text, 'Crushed or whole'::text, 3),
      ('ingredient'::text, 'Salt'::text, 1::numeric, 'tsp'::text, 'For pasta water; adjust to taste'::text, 4),
      ('stage'::text, 'Cooked pasta'::text, null::numeric, null::text, 'Al dente'::text, 5),
      ('stage'::text, 'Tomato sauce'::text, null::numeric, null::text, null::text, 6),
      ('stage'::text, 'Plated pasta'::text, null::numeric, null::text, null::text, 7)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (
    recipe_id, from_node_id, to_node_id, label, tools, skills, position
  )
  select
    n_from.recipe_id,
    n_from.id,
    n_to.id,
    e.label,
    e.tools,
    e.skills,
    e.position
  from (
    values
      -- pasta path
      (0, 5, 'Boil until al dente'::text, array['pot', 'colander']::text[], array['boil']::text[], 0),
      (4, 5, 'Salt the water'::text, array[]::text[], array[]::text[], 1),
      -- sauce path (parallel to pasta)
      (1, 6, 'Warm oil'::text, array['saucepan']::text[], array[]::text[], 2),
      (2, 6, 'Sauté garlic'::text, array['knife']::text[], array['mince']::text[], 3),
      (3, 6, 'Simmer into sauce'::text, array['wooden spoon']::text[], array['simmer']::text[], 4),
      -- join: both branches into plated pasta
      (5, 7, 'Drain and add pasta'::text, array['tongs']::text[], array[]::text[], 5),
      (6, 7, 'Toss with sauce'::text, array['tongs']::text[], array['combine']::text[], 6)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- =============================================================================
-- 3. garlic-butter-toast — short linear contrast with tools/skills mix
-- Shape: bread → toasted bread ← garlic butter ← (butter, garlic)
-- =============================================================================
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'garlic-butter-toast',
    'Garlic Butter Toast',
    'Toast bread and finish with a quick garlic butter.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (
    recipe_id, type, label, amount, unit, note, position
  )
  select
    r.id,
    v.type,
    v.label,
    v.amount,
    v.unit,
    v.note,
    v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Bread'::text, 2::numeric, 'slices'::text, 'Sturdy sandwich loaf'::text, 0),
      ('ingredient'::text, 'Butter'::text, 30::numeric, 'g'::text, 'Softened'::text, 1),
      ('ingredient'::text, 'Garlic'::text, 1::numeric, 'clove'::text, null::text, 2),
      ('stage'::text, 'Toasted bread'::text, null::numeric, null::text, null::text, 3),
      ('stage'::text, 'Garlic butter'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Finished toast'::text, null::numeric, null::text, null::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (
    recipe_id, from_node_id, to_node_id, label, tools, skills, position
  )
  select
    n_from.recipe_id,
    n_from.id,
    n_to.id,
    e.label,
    e.tools,
    e.skills,
    e.position
  from (
    values
      (0, 3, 'Toast'::text, array['toaster']::text[], array[]::text[], 0),
      (1, 4, 'Soften and mash'::text, array['small bowl']::text[], array[]::text[], 1),
      (2, 4, 'Mince into butter'::text, array['knife']::text[], array['mince']::text[], 2),
      -- parallel join into finished toast
      (3, 5, 'Spread while warm'::text, array['butter knife']::text[], array[]::text[], 3),
      (4, 5, 'Finish with garlic butter'::text, array[]::text[], array[]::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;
