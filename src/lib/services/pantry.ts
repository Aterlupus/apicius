import type { SupabaseClient } from "@supabase/supabase-js";
import type { PantryItem } from "@/types";

/** Postgres unique_violation — surfaced when normalized label already exists for the user. */
export const PANTRY_UNIQUE_VIOLATION = "23505";

export const PANTRY_DUPLICATE_MESSAGE = "You already have this item in your pantry";

interface PantryRow {
  id: number | string;
  user_id: string;
  label: string;
  created_at: string;
  updated_at: string;
}

export class PantryError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = "PantryError";
    this.code = code;
  }

  get isUniqueViolation(): boolean {
    return this.code === PANTRY_UNIQUE_VIOLATION;
  }
}

function toNumber(value: number | string): number {
  return typeof value === "number" ? value : Number(value);
}

function mapItem(row: PantryRow): PantryItem {
  return {
    id: toNumber(row.id),
    userId: row.user_id,
    label: row.label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function throwPantryError(operation: string, error: { message: string; code?: string }): never {
  if (error.code === PANTRY_UNIQUE_VIOLATION) {
    throw new PantryError(PANTRY_DUPLICATE_MESSAGE, PANTRY_UNIQUE_VIOLATION);
  }
  throw new PantryError(`${operation} failed: ${error.message}`, error.code ?? null);
}

/**
 * Pantry reads/writes for authenticated SSR callers.
 * Pass the cookie Supabase client from `createClient` so RLS applies;
 * do not pass a service-role client.
 */
export async function listPantry(client: SupabaseClient): Promise<PantryItem[]> {
  const { data, error } = await client
    .from("pantry_items")
    .select("id, user_id, label, created_at, updated_at")
    .order("label", { ascending: true })
    .overrideTypes<PantryRow[], { merge: false }>();

  if (error) {
    throwPantryError("listPantry", error);
  }
  const rows = data as PantryRow[] | null;
  if (rows == null) {
    throw new PantryError("listPantry failed: unexpected null data");
  }

  return rows.map(mapItem);
}

export async function addPantryItem(client: SupabaseClient, userId: string, label: string): Promise<PantryItem> {
  const trimmed = label.trim();
  const { data, error } = await client
    .from("pantry_items")
    .insert({ user_id: userId, label: trimmed })
    .select("id, user_id, label, created_at, updated_at")
    .single()
    .overrideTypes<PantryRow, { merge: false }>();

  if (error) {
    throwPantryError("addPantryItem", error);
  }
  // .single() + overrideTypes: data is non-null when error is absent
  return mapItem(data);
}

export async function updatePantryItem(client: SupabaseClient, id: number, label: string): Promise<PantryItem> {
  const trimmed = label.trim();
  const { data, error } = await client
    .from("pantry_items")
    .update({ label: trimmed, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, user_id, label, created_at, updated_at")
    .single()
    .overrideTypes<PantryRow, { merge: false }>();

  if (error) {
    throwPantryError("updatePantryItem", error);
  }
  // .single() + overrideTypes: data is non-null when error is absent
  return mapItem(data);
}

export async function deletePantryItem(client: SupabaseClient, id: number): Promise<void> {
  const { data, error } = await client
    .from("pantry_items")
    .delete()
    .eq("id", id)
    .select("id")
    .overrideTypes<{ id: number | string }[], { merge: false }>();

  if (error) {
    throwPantryError("deletePantryItem", error);
  }
  const rows = data as { id: number | string }[] | null;
  if (!rows?.length) {
    throw new PantryError("deletePantryItem failed: item not found");
  }
}
