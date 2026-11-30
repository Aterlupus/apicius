import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FEED_PAGE_SIZE } from "@/lib/services/feed-page";
import type { RecipeFeedCard, RecipeSummary } from "@/types";

type FeedMode = "ok" | "empty" | "error";

interface Props {
  mode: FeedMode;
  initialRecipes?: (RecipeSummary | RecipeFeedCard)[];
  pageSize?: number;
  hasMore?: boolean;
}

interface FeedPageJson {
  ok: true;
  recipes: (RecipeSummary | RecipeFeedCard)[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

interface FeedErrorJson {
  ok: false;
  error: string;
}

function isMatchedCard(recipe: RecipeSummary | RecipeFeedCard): recipe is RecipeFeedCard {
  return "missingLabels" in recipe;
}

function RecipeCard({ recipe }: { recipe: RecipeSummary | RecipeFeedCard }) {
  const matched = isMatchedCard(recipe);
  return (
    <li>
      <a
        href={`/recipes/${recipe.slug}`}
        className="block h-full rounded-xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl transition-colors hover:border-white/20 hover:bg-white/10"
        data-pantry-match={matched ? "true" : undefined}
        data-missing-count={matched ? String(recipe.missingCount) : undefined}
      >
        <h2 className="mb-2 text-lg font-semibold text-white">{recipe.title}</h2>
        {recipe.description ? (
          <p className="text-sm leading-relaxed text-blue-100/60">{recipe.description}</p>
        ) : (
          <p className="text-sm leading-relaxed text-blue-100/40">No description</p>
        )}
        {matched && (
          <div className="mt-4 border-t border-white/10 pt-3">
            {recipe.missingCount === 0 ? (
              <p className="text-sm text-emerald-200/80">Nothing to buy</p>
            ) : (
              <>
                <p className="mb-2 text-xs tracking-wide text-blue-100/50 uppercase">{`To buy (${recipe.missingCount})`}</p>
                <ul className="flex flex-col gap-1">
                  {recipe.missingLabels.map((label) => (
                    <li key={label} className="text-sm text-amber-100/80">
                      {label}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </a>
    </li>
  );
}

export default function RecipeFeed({
  mode,
  initialRecipes = [],
  pageSize = FEED_PAGE_SIZE,
  hasMore: initialHasMore = false,
}: Props) {
  const [recipes, setRecipes] = useState(initialRecipes);
  const [offset, setOffset] = useState(initialRecipes.length);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function loadMore() {
    if (loading || !hasMore) return;
    setLoading(true);
    setLoadError(null);

    try {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(pageSize),
      });
      const response = await fetch(`/api/feed/recipes?${params}`, {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      const body = (await response.json()) as FeedPageJson | FeedErrorJson;
      if (!response.ok || !body.ok) {
        setLoadError(!body.ok ? body.error : "Could not load more recipes");
        setLoading(false);
        return;
      }
      setRecipes((prev) => [...prev, ...body.recipes]);
      setOffset(body.offset + body.recipes.length);
      setHasMore(body.hasMore);
      setLoading(false);
    } catch {
      setLoadError("Could not load more recipes");
      setLoading(false);
    }
  }

  if (mode === "error") {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center backdrop-blur-xl">
        <h2 className="mb-2 text-xl font-semibold text-white">Feed unavailable</h2>
        <p className="text-sm leading-relaxed text-blue-100/60">
          We could not load recipes right now. Please try again in a moment.
        </p>
      </div>
    );
  }

  if (mode === "empty") {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center backdrop-blur-xl">
        <h2 className="mb-2 text-xl font-semibold text-white">No recipes yet</h2>
        <p className="text-sm leading-relaxed text-blue-100/60">
          The catalog has no recipes. Check back once recipes are added.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {recipes.map((recipe) => (
          <RecipeCard key={recipe.id} recipe={recipe} />
        ))}
      </ul>

      {hasMore && (
        <div className="flex flex-col items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            data-feed-load-more="true"
            disabled={loading}
            onClick={() => void loadMore()}
          >
            {loading ? "Loading…" : "Load more"}
          </Button>
          {loadError && <p className="text-sm text-amber-100/80">{loadError}</p>}
        </div>
      )}
    </div>
  );
}
