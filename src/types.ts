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
