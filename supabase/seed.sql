-- Recipe catalog seed (F-01 / recipe-graph-seed Phase 3 + feed load-more).
-- 16 recipes so /feed (FEED_PAGE_SIZE=6) has multiple pages.
-- Core topology oracles: scrambled-eggs, weeknight-pasta, garlic-butter-toast.
-- Stress-test topology: sunday-roast-plate (nested 2-way + final 4-way parallel joins).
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

-- =============================================================================
-- Catalog fillers (linear / short graphs) — enough rows for feed pagination.
-- =============================================================================

-- 4. avocado-toast
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'avocado-toast',
    'Avocado Toast',
    'Mash avocado on toasted bread with lemon and salt.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Bread'::text, 2::numeric, 'slices'::text, null::text, 0),
      ('ingredient'::text, 'Avocado'::text, 1::numeric, 'pc'::text, 'Ripe'::text, 1),
      ('ingredient'::text, 'Lemon'::text, 0.5::numeric, 'pc'::text, null::text, 2),
      ('ingredient'::text, 'Salt'::text, 1::numeric, 'pinch'::text, null::text, 3),
      ('stage'::text, 'Toasted bread'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Mashed avocado'::text, null::numeric, null::text, null::text, 5),
      ('stage'::text, 'Finished toast'::text, null::numeric, null::text, null::text, 6)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 4, 'Toast'::text, array['toaster']::text[], array[]::text[], 0),
      (1, 5, 'Mash'::text, array['bowl', 'fork']::text[], array['mash']::text[], 1),
      (2, 5, 'Squeeze lemon'::text, array[]::text[], array[]::text[], 2),
      (3, 5, 'Season'::text, array[]::text[], array[]::text[], 3),
      (4, 6, 'Spread avocado'::text, array['knife']::text[], array[]::text[], 4),
      (5, 6, 'Top the toast'::text, array[]::text[], array['assemble']::text[], 5)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 5. oatmeal-bowl
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'oatmeal-bowl',
    'Oatmeal Bowl',
    'Stovetop oats finished with banana and honey.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Rolled oats'::text, 80::numeric, 'g'::text, null::text, 0),
      ('ingredient'::text, 'Milk'::text, 250::numeric, 'ml'::text, 'Or water'::text, 1),
      ('ingredient'::text, 'Banana'::text, 1::numeric, 'pc'::text, 'Sliced'::text, 2),
      ('ingredient'::text, 'Honey'::text, 1::numeric, 'tbsp'::text, null::text, 3),
      ('stage'::text, 'Cooked oats'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Finished bowl'::text, null::numeric, null::text, null::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 4, 'Simmer oats'::text, array['saucepan', 'spoon']::text[], array['simmer']::text[], 0),
      (1, 4, 'Add liquid'::text, array[]::text[], array[]::text[], 1),
      (4, 5, 'Bowl up'::text, array['bowl']::text[], array[]::text[], 2),
      (2, 5, 'Top with banana'::text, array['knife']::text[], array[]::text[], 3),
      (3, 5, 'Drizzle honey'::text, array[]::text[], array[]::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 6. grilled-cheese
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'grilled-cheese',
    'Grilled Cheese',
    'Crispy sandwich with melted cheddar.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Bread'::text, 2::numeric, 'slices'::text, null::text, 0),
      ('ingredient'::text, 'Cheddar'::text, 60::numeric, 'g'::text, 'Sliced'::text, 1),
      ('ingredient'::text, 'Butter'::text, 15::numeric, 'g'::text, null::text, 2),
      ('stage'::text, 'Assembled sandwich'::text, null::numeric, null::text, null::text, 3),
      ('stage'::text, 'Grilled sandwich'::text, null::numeric, null::text, 'Golden both sides'::text, 4)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 3, 'Layer bread'::text, array[]::text[], array[]::text[], 0),
      (1, 3, 'Add cheese'::text, array[]::text[], array[]::text[], 1),
      (2, 4, 'Butter the pan'::text, array['skillet']::text[], array[]::text[], 2),
      (3, 4, 'Grill until melted'::text, array['spatula']::text[], array['grill']::text[], 3)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 7. tomato-soup
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'tomato-soup',
    'Tomato Soup',
    'Quick blended tomato soup with onion and stock.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Canned tomatoes'::text, 400::numeric, 'g'::text, null::text, 0),
      ('ingredient'::text, 'Onion'::text, 1::numeric, 'pc'::text, 'Chopped'::text, 1),
      ('ingredient'::text, 'Vegetable stock'::text, 300::numeric, 'ml'::text, null::text, 2),
      ('ingredient'::text, 'Olive oil'::text, 1::numeric, 'tbsp'::text, null::text, 3),
      ('stage'::text, 'Softened aromatics'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Simmered soup'::text, null::numeric, null::text, null::text, 5),
      ('stage'::text, 'Blended soup'::text, null::numeric, null::text, null::text, 6)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (3, 4, 'Warm oil'::text, array['pot']::text[], array[]::text[], 0),
      (1, 4, 'Sweat onion'::text, array['knife']::text[], array['sauté']::text[], 1),
      (0, 5, 'Add tomatoes'::text, array[]::text[], array[]::text[], 2),
      (2, 5, 'Add stock and simmer'::text, array['wooden spoon']::text[], array['simmer']::text[], 3),
      (4, 5, 'Combine base'::text, array[]::text[], array[]::text[], 4),
      (5, 6, 'Blend smooth'::text, array['blender']::text[], array['blend']::text[], 5)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 8. greek-salad
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'greek-salad',
    'Greek Salad',
    'No-cook salad with cucumber, tomato, feta, and olives.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Cucumber'::text, 1::numeric, 'pc'::text, null::text, 0),
      ('ingredient'::text, 'Tomato'::text, 2::numeric, 'pcs'::text, null::text, 1),
      ('ingredient'::text, 'Feta'::text, 100::numeric, 'g'::text, null::text, 2),
      ('ingredient'::text, 'Olives'::text, 50::numeric, 'g'::text, 'Kalamata'::text, 3),
      ('ingredient'::text, 'Olive oil'::text, 2::numeric, 'tbsp'::text, null::text, 4),
      ('stage'::text, 'Chopped vegetables'::text, null::numeric, null::text, null::text, 5),
      ('stage'::text, 'Dressed salad'::text, null::numeric, null::text, null::text, 6)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 5, 'Dice cucumber'::text, array['knife', 'cutting board']::text[], array['chop']::text[], 0),
      (1, 5, 'Chop tomato'::text, array['knife']::text[], array['chop']::text[], 1),
      (5, 6, 'Toss vegetables'::text, array['bowl']::text[], array[]::text[], 2),
      (2, 6, 'Add feta'::text, array[]::text[], array[]::text[], 3),
      (3, 6, 'Add olives'::text, array[]::text[], array[]::text[], 4),
      (4, 6, 'Dress with oil'::text, array[]::text[], array[]::text[], 5)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 9. fried-rice
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'fried-rice',
    'Fried Rice',
    'Weeknight fried rice with egg, peas, and soy.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Cooked rice'::text, 300::numeric, 'g'::text, 'Day-old preferred'::text, 0),
      ('ingredient'::text, 'Eggs'::text, 2::numeric, 'pcs'::text, null::text, 1),
      ('ingredient'::text, 'Frozen peas'::text, 80::numeric, 'g'::text, null::text, 2),
      ('ingredient'::text, 'Soy sauce'::text, 2::numeric, 'tbsp'::text, null::text, 3),
      ('ingredient'::text, 'Neutral oil'::text, 1::numeric, 'tbsp'::text, null::text, 4),
      ('stage'::text, 'Scrambled egg'::text, null::numeric, null::text, null::text, 5),
      ('stage'::text, 'Fried rice'::text, null::numeric, null::text, null::text, 6)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (4, 5, 'Heat oil'::text, array['wok']::text[], array[]::text[], 0),
      (1, 5, 'Scramble eggs'::text, array['spatula']::text[], array['scramble']::text[], 1),
      (0, 6, 'Add rice'::text, array[]::text[], array['stir-fry']::text[], 2),
      (2, 6, 'Add peas'::text, array[]::text[], array[]::text[], 3),
      (3, 6, 'Season with soy'::text, array[]::text[], array[]::text[], 4),
      (5, 6, 'Fold in egg'::text, array['spatula']::text[], array['combine']::text[], 5)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 10. banana-pancakes
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'banana-pancakes',
    'Banana Pancakes',
    'Two-ingredient style pancakes with flour for structure.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Banana'::text, 2::numeric, 'pcs'::text, 'Ripe'::text, 0),
      ('ingredient'::text, 'Eggs'::text, 2::numeric, 'pcs'::text, null::text, 1),
      ('ingredient'::text, 'Flour'::text, 40::numeric, 'g'::text, null::text, 2),
      ('stage'::text, 'Batter'::text, null::numeric, null::text, null::text, 3),
      ('stage'::text, 'Cooked pancakes'::text, null::numeric, null::text, null::text, 4)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 3, 'Mash banana'::text, array['bowl', 'fork']::text[], array['mash']::text[], 0),
      (1, 3, 'Beat in eggs'::text, array['whisk']::text[], array['whisk']::text[], 1),
      (2, 3, 'Fold in flour'::text, array[]::text[], array[]::text[], 2),
      (3, 4, 'Cook pancakes'::text, array['nonstick pan', 'spatula']::text[], array['fry']::text[], 3)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 11. hummus-wrap
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'hummus-wrap',
    'Hummus Wrap',
    'No-cook wrap with hummus, greens, and cucumber.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Tortilla'::text, 1::numeric, 'pc'::text, null::text, 0),
      ('ingredient'::text, 'Hummus'::text, 80::numeric, 'g'::text, null::text, 1),
      ('ingredient'::text, 'Lettuce'::text, 2::numeric, 'leaves'::text, null::text, 2),
      ('ingredient'::text, 'Cucumber'::text, 0.25::numeric, 'pc'::text, 'Sliced'::text, 3),
      ('stage'::text, 'Spread tortilla'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Rolled wrap'::text, null::numeric, null::text, null::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 4, 'Warm tortilla'::text, array[]::text[], array[]::text[], 0),
      (1, 4, 'Spread hummus'::text, array['knife']::text[], array[]::text[], 1),
      (2, 5, 'Add lettuce'::text, array[]::text[], array[]::text[], 2),
      (3, 5, 'Add cucumber'::text, array['knife']::text[], array[]::text[], 3),
      (4, 5, 'Roll tightly'::text, array[]::text[], array['assemble']::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 12. roast-chicken-thighs
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'roast-chicken-thighs',
    'Roast Chicken Thighs',
    'Oven-roasted thighs with garlic and olive oil.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Chicken thighs'::text, 4::numeric, 'pcs'::text, 'Bone-in'::text, 0),
      ('ingredient'::text, 'Olive oil'::text, 2::numeric, 'tbsp'::text, null::text, 1),
      ('ingredient'::text, 'Garlic'::text, 3::numeric, 'cloves'::text, null::text, 2),
      ('ingredient'::text, 'Salt'::text, 1::numeric, 'tsp'::text, null::text, 3),
      ('stage'::text, 'Seasoned thighs'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Roasted thighs'::text, null::numeric, null::text, 'Crispy skin'::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 4, 'Pat dry'::text, array['paper towel']::text[], array[]::text[], 0),
      (1, 4, 'Coat with oil'::text, array['bowl']::text[], array[]::text[], 1),
      (2, 4, 'Add garlic'::text, array['knife']::text[], array['mince']::text[], 2),
      (3, 4, 'Season'::text, array[]::text[], array[]::text[], 3),
      (4, 5, 'Roast hot'::text, array['sheet pan', 'oven']::text[], array['roast']::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 13. veggie-stir-fry
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'veggie-stir-fry',
    'Veggie Stir Fry',
    'Fast skillet vegetables with garlic and soy.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Broccoli'::text, 200::numeric, 'g'::text, 'Florets'::text, 0),
      ('ingredient'::text, 'Bell pepper'::text, 1::numeric, 'pc'::text, 'Sliced'::text, 1),
      ('ingredient'::text, 'Garlic'::text, 2::numeric, 'cloves'::text, null::text, 2),
      ('ingredient'::text, 'Soy sauce'::text, 2::numeric, 'tbsp'::text, null::text, 3),
      ('ingredient'::text, 'Neutral oil'::text, 1::numeric, 'tbsp'::text, null::text, 4),
      ('stage'::text, 'Hot skillet'::text, null::numeric, null::text, null::text, 5),
      ('stage'::text, 'Stir-fried vegetables'::text, null::numeric, null::text, 'Crisp-tender'::text, 6)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (4, 5, 'Heat oil'::text, array['wok']::text[], array[]::text[], 0),
      (2, 5, 'Sauté garlic'::text, array[]::text[], array['sauté']::text[], 1),
      (0, 6, 'Add broccoli'::text, array['spatula']::text[], array['stir-fry']::text[], 2),
      (1, 6, 'Add pepper'::text, array[]::text[], array[]::text[], 3),
      (3, 6, 'Splash soy'::text, array[]::text[], array[]::text[], 4),
      (5, 6, 'Toss together'::text, array[]::text[], array['combine']::text[], 5)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 14. yogurt-parfait
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'yogurt-parfait',
    'Yogurt Parfait',
    'Layered yogurt with granola and berries.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Greek yogurt'::text, 200::numeric, 'g'::text, null::text, 0),
      ('ingredient'::text, 'Granola'::text, 40::numeric, 'g'::text, null::text, 1),
      ('ingredient'::text, 'Berries'::text, 80::numeric, 'g'::text, null::text, 2),
      ('stage'::text, 'Layered parfait'::text, null::numeric, null::text, null::text, 3)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (0, 3, 'Spoon yogurt'::text, array['glass']::text[], array[]::text[], 0),
      (1, 3, 'Add granola'::text, array[]::text[], array[]::text[], 1),
      (2, 3, 'Top with berries'::text, array[]::text[], array['assemble']::text[], 2)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- 15. black-bean-tacos
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'black-bean-tacos',
    'Black Bean Tacos',
    'Warm tortillas filled with spiced black beans and salsa.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Corn tortillas'::text, 4::numeric, 'pcs'::text, null::text, 0),
      ('ingredient'::text, 'Black beans'::text, 250::numeric, 'g'::text, 'Drained'::text, 1),
      ('ingredient'::text, 'Cumin'::text, 1::numeric, 'tsp'::text, null::text, 2),
      ('ingredient'::text, 'Salsa'::text, 80::numeric, 'g'::text, null::text, 3),
      ('stage'::text, 'Seasoned beans'::text, null::numeric, null::text, null::text, 4),
      ('stage'::text, 'Filled tacos'::text, null::numeric, null::text, null::text, 5)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      (1, 4, 'Warm beans'::text, array['saucepan']::text[], array[]::text[], 0),
      (2, 4, 'Season with cumin'::text, array['spoon']::text[], array[]::text[], 1),
      (0, 5, 'Warm tortillas'::text, array['skillet']::text[], array[]::text[], 2),
      (4, 5, 'Fill with beans'::text, array[]::text[], array['assemble']::text[], 3),
      (3, 5, 'Top with salsa'::text, array[]::text[], array[]::text[], 4)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;

-- =============================================================================
-- 16. sunday-roast-plate — nested parallel joins (graph display stress fixture)
-- Shape:
--   beef ──→ seasoned ──→ roasted beef ─────────────────────────────┐
--                                                                    │
--   potatoes ──→ boiled ─┐                                           ├──→ plated roast
--                         ├──→ mashed potatoes ──────────────────────┤
--   butter+garlic ──→ garlic butter ─┘                               │
--                                                                    │
--   broccoli ──→ blanched ──→ garlic broccoli ───────────────────────┤
--                                                                    │
--   flour+stock+butter ──→ pan gravy ────────────────────────────────┘
-- Joins: mashed (2 stage→stage) + plated (4 stage→stage).
-- =============================================================================
with recipe as (
  insert into public.recipes (slug, title, description)
  values (
    'sunday-roast-plate',
    'Sunday Roast Plate',
    'Roast beef with garlic mash, sautéed broccoli, and pan gravy — parallel paths that join on the plate.'
  )
  returning id
),
nodes as (
  insert into public.recipe_nodes (recipe_id, type, label, amount, unit, note, position)
  select r.id, v.type, v.label, v.amount, v.unit, v.note, v.position
  from recipe r
  cross join (
    values
      ('ingredient'::text, 'Beef roast'::text, 1::numeric, 'kg'::text, 'Tied sirloin or similar'::text, 0),
      ('ingredient'::text, 'Potatoes'::text, 800::numeric, 'g'::text, 'Floury, peeled'::text, 1),
      ('ingredient'::text, 'Broccoli'::text, 400::numeric, 'g'::text, 'Florets'::text, 2),
      ('ingredient'::text, 'Butter'::text, 60::numeric, 'g'::text, 'Divided'::text, 3),
      ('ingredient'::text, 'Garlic'::text, 3::numeric, 'cloves'::text, null::text, 4),
      ('ingredient'::text, 'Flour'::text, 2::numeric, 'tbsp'::text, null::text, 5),
      ('ingredient'::text, 'Beef stock'::text, 250::numeric, 'ml'::text, null::text, 6),
      ('ingredient'::text, 'Salt'::text, 2::numeric, 'tsp'::text, null::text, 7),
      ('ingredient'::text, 'Olive oil'::text, 1::numeric, 'tbsp'::text, null::text, 8),
      ('ingredient'::text, 'Black pepper'::text, 1::numeric, 'tsp'::text, null::text, 9),
      ('stage'::text, 'Seasoned roast'::text, null::numeric, null::text, null::text, 10),
      ('stage'::text, 'Roasted beef'::text, null::numeric, null::text, 'Rest 15 minutes before carving'::text, 11),
      ('stage'::text, 'Boiled potatoes'::text, null::numeric, null::text, 'Fork-tender'::text, 12),
      ('stage'::text, 'Garlic butter'::text, null::numeric, null::text, null::text, 13),
      ('stage'::text, 'Mashed potatoes'::text, null::numeric, null::text, null::text, 14),
      ('stage'::text, 'Blanched broccoli'::text, null::numeric, null::text, 'Bright green'::text, 15),
      ('stage'::text, 'Garlic broccoli'::text, null::numeric, null::text, 'Crisp-tender'::text, 16),
      ('stage'::text, 'Pan gravy'::text, null::numeric, null::text, 'Smooth, pourable'::text, 17),
      ('stage'::text, 'Plated roast'::text, null::numeric, null::text, null::text, 18)
  ) as v (type, label, amount, unit, note, position)
  returning id, recipe_id, position
),
edges as (
  insert into public.recipe_edges (recipe_id, from_node_id, to_node_id, label, tools, skills, position)
  select n_from.recipe_id, n_from.id, n_to.id, e.label, e.tools, e.skills, e.position
  from (
    values
      -- beef path
      (0, 10, 'Pat dry'::text, array['cutting board', 'paper towel']::text[], array[]::text[], 0),
      (7, 10, 'Season with salt'::text, array[]::text[], array[]::text[], 1),
      (9, 10, 'Crack pepper'::text, array[]::text[], array[]::text[], 2),
      (10, 11, 'Roast hot then rest'::text, array['roasting pan', 'oven']::text[], array['roast']::text[], 3),
      -- potato + garlic-butter path (join into mash)
      (1, 12, 'Boil until tender'::text, array['pot']::text[], array['boil']::text[], 4),
      (7, 12, 'Salt the water'::text, array[]::text[], array[]::text[], 5),
      (3, 13, 'Soften butter'::text, array['small bowl']::text[], array[]::text[], 6),
      (4, 13, 'Mince garlic into butter'::text, array['knife']::text[], array['mince']::text[], 7),
      (12, 14, 'Drain potatoes'::text, array['colander']::text[], array[]::text[], 8),
      (13, 14, 'Mash with garlic butter'::text, array['potato masher']::text[], array['mash']::text[], 9),
      -- broccoli path
      (2, 15, 'Blanch briefly'::text, array['pot']::text[], array['blanch']::text[], 10),
      (15, 16, 'Transfer to hot pan'::text, array['skillet', 'tongs']::text[], array[]::text[], 11),
      (4, 16, 'Sauté with garlic'::text, array['knife']::text[], array['sauté']::text[], 12),
      (8, 16, 'Glaze with oil'::text, array[]::text[], array[]::text[], 13),
      -- gravy path
      (5, 17, 'Cook flour into roux'::text, array['saucepan', 'whisk']::text[], array[]::text[], 14),
      (6, 17, 'Whisk in stock'::text, array['whisk']::text[], array['simmer']::text[], 15),
      (3, 17, 'Mount with butter'::text, array['spoon']::text[], array['sauce']::text[], 16),
      -- final 4-way parallel join onto the plate
      (11, 18, 'Carve the roast'::text, array['carving knife', 'cutting board']::text[], array['carve']::text[], 17),
      (14, 18, 'Spoon the mash'::text, array['spoon']::text[], array[]::text[], 18),
      (16, 18, 'Add the broccoli'::text, array['tongs']::text[], array[]::text[], 19),
      (17, 18, 'Nap with gravy'::text, array['ladle']::text[], array['plate']::text[], 20)
  ) as e (from_pos, to_pos, label, tools, skills, position)
  join nodes n_from on n_from.position = e.from_pos
  join nodes n_to on n_to.position = e.to_pos
  returning id
)
select 1;
