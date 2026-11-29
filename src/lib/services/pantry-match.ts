import type { PantryMatchResult, RecipeFeedCard } from "@/types";

/** Trim + case-fold aligned with Postgres `lower(trim(label))` unique index (MVP Latin seeds). */
export function normalizePantryLabel(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Compare pantry labels to a recipe's ingredient labels.
 * Coverage is matchedCount / recipeIngredientCount, or 1 when the recipe has no ingredients.
 * `missingLabels` keeps the recipe's original label strings in input order.
 */
export function matchPantryToRecipe(
  pantryLabels: readonly string[],
  recipeIngredientLabels: readonly string[],
): PantryMatchResult {
  const pantryNorm = new Set(pantryLabels.map(normalizePantryLabel));
  const recipeIngredientCount = recipeIngredientLabels.length;

  const missingLabels: string[] = [];
  let matchedCount = 0;

  for (const label of recipeIngredientLabels) {
    if (pantryNorm.has(normalizePantryLabel(label))) {
      matchedCount += 1;
    } else {
      missingLabels.push(label);
    }
  }

  const missingCount = missingLabels.length;
  const coverage = recipeIngredientCount === 0 ? 1 : matchedCount / recipeIngredientCount;

  return {
    missingLabels,
    matchedCount,
    recipeIngredientCount,
    missingCount,
    coverage,
  };
}

/**
 * Soft-sort remis: missingCount ↑, coverage ↓, title ↑, slug ↑.
 * Call only when pantry is non-empty; empty pantry keeps listRecipes title→slug order (do not sort).
 */
export function compareMatchedFeedCards(
  a: Pick<RecipeFeedCard, "missingCount" | "coverage" | "title" | "slug">,
  b: Pick<RecipeFeedCard, "missingCount" | "coverage" | "title" | "slug">,
): number {
  return (
    a.missingCount - b.missingCount ||
    b.coverage - a.coverage ||
    a.title.localeCompare(b.title) ||
    a.slug.localeCompare(b.slug)
  );
}

/** Stable soft-sort of enriched feed cards (non-empty pantry path). */
export function sortMatchedFeedCards(cards: readonly RecipeFeedCard[]): RecipeFeedCard[] {
  return [...cards].toSorted(compareMatchedFeedCards);
}
