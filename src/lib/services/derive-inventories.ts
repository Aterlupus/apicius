import type { RecipeEdge, RecipeIngredient, RecipeNode } from "@/types";

export interface DerivedInventories {
  ingredients: RecipeIngredient[];
  tools: string[];
  skills: string[];
}

/**
 * Derive shopping-list style inventories from a recipe graph.
 * Ingredients keep node order by `position`; tools/skills are unique then sorted.
 */
export function deriveInventories(nodes: RecipeNode[], edges: RecipeEdge[]): DerivedInventories {
  const ingredients: RecipeIngredient[] = nodes
    .filter((node) => node.type === "ingredient")
    .toSorted((a, b) => a.position - b.position)
    .map((node) => ({
      id: node.id,
      label: node.label,
      amount: node.amount,
      unit: node.unit,
      note: node.note,
      position: node.position,
    }));

  return {
    ingredients,
    tools: uniqueSorted(edges.flatMap((edge) => edge.tools)),
    skills: uniqueSorted(edges.flatMap((edge) => edge.skills)),
  };
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].toSorted((a, b) => a.localeCompare(b));
}
