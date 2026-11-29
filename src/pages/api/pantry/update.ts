import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { updatePantryItem } from "@/lib/services/pantry";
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

const updateSchema = z.object({
  id: z.coerce.number().int().positive("Invalid item"),
  label: z.string().trim().min(1, "Label is required").max(100, "Label is too long"),
});

export const POST: APIRoute = async (context) => {
  const json = wantsJson(context.request);
  const form = await context.request.formData();
  const parsed = updateSchema.safeParse({
    id: formString(form, "id"),
    label: formString(form, "label"),
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid input";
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
    const item = await updatePantryItem(supabase, parsed.data.id, parsed.data.label);
    return json ? pantryJsonOk(item) : context.redirect(pantrySuccessRedirect());
  } catch (error) {
    const result = pantryCatchResponse(context.request, error);
    return typeof result === "string" ? context.redirect(result) : result;
  }
};
