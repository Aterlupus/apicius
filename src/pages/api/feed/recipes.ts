import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { enrichFeedRecipes, FEED_PAGE_SIZE, paginateFeed } from "@/lib/services/feed";
import { listPantry } from "@/lib/services/pantry";
import { listRecipes } from "@/lib/services/recipes";
import { pantryJsonError, requirePantrySession } from "../pantry/_shared";
import type { PantryItem } from "@/types";

export const prerender = false;

const querySchema = z.object({
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(FEED_PAGE_SIZE),
});

export const GET: APIRoute = async (context) => {
  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return pantryJsonError("Supabase is not configured", 503);
  }

  const gate = await requirePantrySession(supabase, context.request);
  if (gate instanceof Response) return gate;
  if (typeof gate === "string") {
    return pantryJsonError("Sign in required", 401);
  }

  const parsed = querySchema.safeParse({
    offset: context.url.searchParams.get("offset") ?? undefined,
    limit: context.url.searchParams.get("limit") ?? undefined,
  });
  if (!parsed.success) {
    return pantryJsonError(parsed.error.issues[0]?.message ?? "Invalid query", 400);
  }

  try {
    const recipes = await listRecipes(supabase);
    let pantryItems: PantryItem[] = [];
    try {
      pantryItems = await listPantry(supabase);
    } catch {
      pantryItems = [];
    }

    const items = await enrichFeedRecipes(supabase, recipes, pantryItems);
    const { page, total, hasMore } = paginateFeed(items, parsed.data.offset, parsed.data.limit);

    return Response.json({
      ok: true as const,
      recipes: page,
      total,
      offset: parsed.data.offset,
      limit: parsed.data.limit,
      hasMore,
    });
  } catch {
    return pantryJsonError("Feed unavailable", 503);
  }
};
