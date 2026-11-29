import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { deletePantryItem } from "@/lib/services/pantry";
import {
  formString,
  pantryCatchResponse,
  pantryErrorRedirect,
  pantryJsonError,
  pantryJsonOk,
  pantrySuccessRedirect,
  requirePantrySession,
  wantsJson,
} from "./_shared";

export const prerender = false;

const deleteSchema = z.object({
  id: z.coerce.number().int().positive("Invalid item"),
});

export const POST: APIRoute = async (context) => {
  const json = wantsJson(context.request);
  const form = await context.request.formData();
  const parsed = deleteSchema.safeParse({
    id: formString(form, "id"),
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid item";
    return json ? pantryJsonError(message) : context.redirect(pantryErrorRedirect(message));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    const message = "Supabase is not configured";
    return json ? pantryJsonError(message) : context.redirect(pantryErrorRedirect(message));
  }

  const gate = await requirePantrySession(supabase, context.request);
  if (gate instanceof Response) return gate;
  if (typeof gate === "string") return context.redirect(gate);

  try {
    await deletePantryItem(supabase, parsed.data.id);
    return json ? pantryJsonOk() : context.redirect(pantrySuccessRedirect());
  } catch (error) {
    const result = pantryCatchResponse(context.request, error);
    return typeof result === "string" ? context.redirect(result) : result;
  }
};
