import { PantryError } from "@/lib/services/pantry";
import type { PantryItem } from "@/types";

export const FEED_PANTRY_HASH = "#pantry";

export function formString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export function wantsJson(request: Request): boolean {
  return request.headers.get("Accept")?.includes("application/json") ?? false;
}

export function pantryJsonOk(item?: PantryItem): Response {
  return Response.json(item ? { ok: true as const, item } : { ok: true as const });
}

export function pantryJsonError(message: string, status = 400): Response {
  return Response.json({ ok: false as const, error: message }, { status });
}

export function pantryErrorRedirect(message: string): string {
  const params = new URLSearchParams({ pantry_error: message });
  return `/feed?${params.toString()}${FEED_PANTRY_HASH}`;
}

export function pantrySuccessRedirect(): string {
  return `/feed${FEED_PANTRY_HASH}`;
}

export function pantryCatchMessage(error: unknown): string {
  if (error instanceof PantryError) {
    return error.isUniqueViolation ? error.message : "Could not update pantry";
  }
  return "Could not update pantry";
}

export function pantryCatchRedirect(error: unknown): string {
  return pantryErrorRedirect(pantryCatchMessage(error));
}

export function pantryCatchResponse(request: Request, error: unknown): Response | string {
  const message = pantryCatchMessage(error);
  return wantsJson(request) ? pantryJsonError(message) : pantryErrorRedirect(message);
}
