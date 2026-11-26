export type RecipeNodeType = "ingredient" | "stage";

export interface RecipeSummary {
  id: number;
  slug: string;
  title: string;
  description: string | null;
}

export interface RecipeNode {
  id: number;
  type: RecipeNodeType;
  label: string;
  amount: number | null;
  unit: string | null;
  note: string | null;
  position: number;
}

export interface RecipeEdge {
  id: number;
  fromNodeId: number;
  toNodeId: number;
  label: string;
  tools: string[];
  skills: string[];
  position: number;
}

/** Derived inventory entry; quantities mirror the source ingredient node. */
export interface RecipeIngredient {
  id: number;
  label: string;
  amount: number | null;
  unit: string | null;
  note: string | null;
  position: number;
}

export interface RecipeDetail extends RecipeSummary {
  nodes: RecipeNode[];
  edges: RecipeEdge[];
  ingredients: RecipeIngredient[];
  tools: string[];
  skills: string[];
}

/** Owner-scoped pantry row; label is free-text display text. */
export interface PantryItem {
  id: number;
  userId: string;
  label: string;
  createdAt: string;
  updatedAt: string;
}

/** Pure match result for pantry labels vs one recipe's ingredient labels. */
export interface PantryMatchResult {
  missingLabels: string[];
  matchedCount: number;
  recipeIngredientCount: number;
  missingCount: number;
  coverage: number;
}

/**
 * Feed card when pantry is non-empty: summary plus soft-sort/match fields.
 * Empty pantry keeps plain `RecipeSummary[]` (no match enrichment).
 */
export interface RecipeFeedCard extends RecipeSummary {
  missingLabels: string[];
  missingCount: number;
  coverage: number;
}
