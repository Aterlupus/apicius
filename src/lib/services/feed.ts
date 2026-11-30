import type { SupabaseClient } from "@supabase/supabase-js";
import { listIngredientLabelsByRecipeIds } from "@/lib/services/recipes";
import { matchPantryToRecipe, sortMatchedFeedCards } from "@/lib/services/pantry-match";
import type { PantryItem, RecipeFeedCard, RecipeSummary } from "@/types";

export { FEED_PAGE_SIZE, paginateFeed, type FeedPage } from "@/lib/services/feed-page";

/**
 * Empty pantry → title/slug order unchanged.
 * Non-empty pantry → match enrichment + soft-sort; ingredient batch failure keeps summaries.
 */
export async function enrichFeedRecipes(
  client: SupabaseClient,
  recipes: readonly RecipeSummary[],
  pantryItems: readonly PantryItem[],
): Promise<(RecipeSummary | RecipeFeedCard)[]> {
  if (pantryItems.length === 0) {
    return [...recipes];
  }

  try {
    const ingredientsByRecipeId = await listIngredientLabelsByRecipeIds(
      client,
      recipes.map((recipe) => recipe.id),
    );
    const pantryLabels = pantryItems.map((item) => item.label);
    const cards: RecipeFeedCard[] = recipes.map((summary) => {
      const match = matchPantryToRecipe(pantryLabels, ingredientsByRecipeId.get(summary.id) ?? []);
      return {
        ...summary,
        missingLabels: match.missingLabels,
        missingCount: match.missingCount,
        coverage: match.coverage,
      };
    });
    return sortMatchedFeedCards(cards);
  } catch {
    return [...recipes];
  }
}
