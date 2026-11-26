import type { SupabaseClient } from "@supabase/supabase-js";
import { deriveInventories } from "@/lib/services/derive-inventories";
import type { RecipeDetail, RecipeEdge, RecipeNode, RecipeNodeType, RecipeSummary } from "@/types";

interface RecipeRow {
  id: number | string;
  slug: string;
  title: string;
  description: string | null;
}

interface NodeRow {
  id: number | string;
  type: string;
  label: string;
  amount: number | string | null;
  unit: string | null;
  note: string | null;
  position: number | string;
}

interface EdgeRow {
  id: number | string;
  from_node_id: number | string;
  to_node_id: number | string;
  label: string;
  tools: string[] | null;
  skills: string[] | null;
  position: number | string;
}

function toNumber(value: number | string): number {
  return typeof value === "number" ? value : Number(value);
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }
  return toNumber(value);
}

function mapSummary(row: RecipeRow): RecipeSummary {
  return {
    id: toNumber(row.id),
    slug: row.slug,
    title: row.title,
    description: row.description,
  };
}

function mapNodeType(type: string): RecipeNodeType {
  if (type === "ingredient" || type === "stage") {
    return type;
  }
  throw new Error(`Unknown recipe node type: ${type}`);
}

function mapNode(row: NodeRow): RecipeNode {
  return {
    id: toNumber(row.id),
    type: mapNodeType(row.type),
    label: row.label,
    amount: toNullableNumber(row.amount),
    unit: row.unit,
    note: row.note,
    position: toNumber(row.position),
  };
}

function mapEdge(row: EdgeRow): RecipeEdge {
  return {
    id: toNumber(row.id),
    fromNodeId: toNumber(row.from_node_id),
    toNodeId: toNumber(row.to_node_id),
    label: row.label,
    tools: row.tools ?? [],
    skills: row.skills ?? [],
    position: toNumber(row.position),
  };
}

function byPosition<T extends { id: number; position: number }>(a: T, b: T): number {
  return a.position - b.position || a.id - b.id;
}

/**
 * Recipe reads for authenticated SSR callers.
 * Pass the cookie Supabase client from `createClient` so RLS applies;
 * do not pass a service-role client.
 */
export async function listRecipes(client: SupabaseClient): Promise<RecipeSummary[]> {
  const { data, error } = await client
    .from("recipes")
    .select("id, slug, title, description")
    .order("title", { ascending: true })
    .order("slug", { ascending: true })
    .overrideTypes<RecipeRow[], { merge: false }>();

  if (error) {
    throw new Error(`listRecipes failed: ${error.message}`);
  }
  // overrideTypes narrows away null, but PostgREST can still return null data at runtime
  const rows = data as RecipeRow[] | null;
  if (rows == null) {
    throw new Error("listRecipes failed: unexpected null data");
  }

  return rows.map(mapSummary);
}

interface IngredientLabelRow {
  recipe_id: number | string;
  label: string;
  position: number | string;
}

/**
 * One-shot ingredient labels for feed match (not N× getRecipeBySlug).
 * Labels per recipe are ordered by node position. Empty `recipeIds` skips the query.
 */
export async function listIngredientLabelsByRecipeIds(
  client: SupabaseClient,
  recipeIds: readonly number[],
): Promise<Map<number, string[]>> {
  const labelsByRecipeId = new Map<number, string[]>();
  if (recipeIds.length === 0) {
    return labelsByRecipeId;
  }

  const { data, error } = await client
    .from("recipe_nodes")
    .select("recipe_id, label, position")
    .eq("type", "ingredient")
    .in("recipe_id", [...recipeIds])
    .order("position", { ascending: true })
    .overrideTypes<IngredientLabelRow[], { merge: false }>();

  if (error) {
    throw new Error(`listIngredientLabelsByRecipeIds failed: ${error.message}`);
  }
  const rows = data as IngredientLabelRow[] | null;
  if (rows == null) {
    throw new Error("listIngredientLabelsByRecipeIds failed: unexpected null data");
  }

  for (const row of rows) {
    const recipeId = toNumber(row.recipe_id);
    const labels = labelsByRecipeId.get(recipeId);
    if (labels) {
      labels.push(row.label);
    } else {
      labelsByRecipeId.set(recipeId, [row.label]);
    }
  }

  return labelsByRecipeId;
}

async function loadDetail(client: SupabaseClient, recipe: RecipeRow): Promise<RecipeDetail> {
  const recipeId = toNumber(recipe.id);

  const [nodesResult, edgesResult] = await Promise.all([
    client
      .from("recipe_nodes")
      .select("id, type, label, amount, unit, note, position")
      .eq("recipe_id", recipeId)
      .order("position", { ascending: true })
      .overrideTypes<NodeRow[], { merge: false }>(),
    client
      .from("recipe_edges")
      .select("id, from_node_id, to_node_id, label, tools, skills, position")
      .eq("recipe_id", recipeId)
      .order("position", { ascending: true })
      .overrideTypes<EdgeRow[], { merge: false }>(),
  ]);

  if (nodesResult.error) {
    throw new Error(`load recipe nodes failed: ${nodesResult.error.message}`);
  }
  if (edgesResult.error) {
    throw new Error(`load recipe edges failed: ${edgesResult.error.message}`);
  }
  // overrideTypes narrows away null, but PostgREST can still return null data at runtime
  const nodeRows = nodesResult.data as NodeRow[] | null;
  const edgeRows = edgesResult.data as EdgeRow[] | null;
  if (nodeRows == null) {
    throw new Error("load recipe nodes failed: unexpected null data");
  }
  if (edgeRows == null) {
    throw new Error("load recipe edges failed: unexpected null data");
  }

  const nodes = nodeRows.map(mapNode).toSorted(byPosition);
  const edges = edgeRows.map(mapEdge).toSorted(byPosition);
  const inventories = deriveInventories(nodes, edges);

  return {
    ...mapSummary(recipe),
    nodes,
    edges,
    ...inventories,
  };
}

/** @see listRecipes for client trust boundary */
export async function getRecipeBySlug(client: SupabaseClient, slug: string): Promise<RecipeDetail | null> {
  const { data, error } = await client
    .from("recipes")
    .select("id, slug, title, description")
    .eq("slug", slug)
    .maybeSingle()
    .overrideTypes<RecipeRow, { merge: false }>();

  if (error) {
    throw new Error(`getRecipeBySlug failed: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  return loadDetail(client, data);
}

/** @see listRecipes for client trust boundary */
export async function getRecipeById(client: SupabaseClient, id: number): Promise<RecipeDetail | null> {
  const { data, error } = await client
    .from("recipes")
    .select("id, slug, title, description")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<RecipeRow, { merge: false }>();

  if (error) {
    throw new Error(`getRecipeById failed: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  return loadDetail(client, data);
}
