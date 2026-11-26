import React, { useState } from "react";
import { CircleAlert, Plus, Refrigerator, X } from "lucide-react";
import { ServerError } from "@/components/auth/ServerError";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PantryItem } from "@/types";

interface Props {
  items: PantryItem[];
  serverError?: string | null;
}

type PantryJson = { ok: true; item?: PantryItem } | { ok: false; error: string };

const inputClass =
  "w-full rounded-lg border bg-white/10 py-2 pr-3 pl-10 text-white placeholder-white/40 transition-colors focus:ring-2 focus:outline-none";

export default function PantryPanel({ items, serverError }: Props) {
  const [label, setLabel] = useState("");
  const [addError, setAddError] = useState<string | undefined>();
  const [panelError, setPanelError] = useState<string | null | undefined>(serverError);
  const [adding, setAdding] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  async function postPantry(action: string, form: HTMLFormElement): Promise<PantryJson> {
    const response = await fetch(action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    });
    return (await response.json()) as PantryJson;
  }

  /**
   * SSR feed match/sort only updates on full navigation (PantryPanel is a client island).
   * assign('/feed#pantry') is a no-op when already on that URL — force reload instead.
   */
  function refreshFeedAfterPantryChange() {
    if (window.location.pathname === "/feed") {
      window.location.reload();
      return;
    }
    window.location.assign("/feed#pantry");
  }

  async function handleAddSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!label.trim()) {
      setAddError("Label is required");
      return;
    }
    setAddError(undefined);
    setPanelError(null);
    setAdding(true);

    try {
      const result = await postPantry("/api/pantry/add", e.currentTarget);
      if (!result.ok) {
        setPanelError(result.error);
        setAdding(false);
        return;
      }
      refreshFeedAfterPantryChange();
    } catch {
      setPanelError("Could not update pantry");
      setAdding(false);
    }
  }

  async function handleDeleteSubmit(e: React.SubmitEvent<HTMLFormElement>, id: number) {
    e.preventDefault();
    setPanelError(null);
    setPendingDeleteId(id);

    try {
      const result = await postPantry("/api/pantry/delete", e.currentTarget);
      if (!result.ok) {
        setPanelError(result.error);
        setPendingDeleteId(null);
        return;
      }
      refreshFeedAfterPantryChange();
    } catch {
      setPanelError("Could not update pantry");
      setPendingDeleteId(null);
    }
  }

  return (
    <section
      id="pantry"
      className="mb-8 rounded-xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl"
      aria-labelledby="pantry-heading"
    >
      <div className="mb-3 flex items-center gap-2">
        <Refrigerator className="size-5 text-purple-300" aria-hidden />
        <h2 id="pantry-heading" className="text-lg font-semibold text-white">
          Your fridge
        </h2>
      </div>
      <p className="mb-4 text-sm text-blue-100/60">
        {items.length === 0
          ? "Add what you have on hand. Feed matching comes in a later step — this is just your list."
          : "Click the X on a tag to remove it, or add another label below."}
      </p>

      <ServerError message={panelError} />

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-blue-100/50">No items yet — add your first label below.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Fridge items">
          {items.map((item) => (
            <li key={item.id}>
              <form
                method="POST"
                action="/api/pantry/delete"
                className="inline"
                onSubmit={(e) => void handleDeleteSubmit(e, item.id)}
              >
                <input type="hidden" name="id" value={item.id} />
                <button
                  type="submit"
                  disabled={pendingDeleteId === item.id}
                  className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-white/10 py-1 pr-1.5 pl-3 text-sm text-white transition hover:border-red-400/40 hover:bg-red-950/40 disabled:opacity-60"
                  aria-label={`Remove ${item.label}`}
                  title={`Remove ${item.label}`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="inline-flex size-5 items-center justify-center rounded-full text-blue-100/70 group-hover:bg-red-500/20 group-hover:text-red-200">
                    <X className="size-3.5" aria-hidden />
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form
        method="POST"
        action="/api/pantry/add"
        className="mt-4"
        onSubmit={(e) => void handleAddSubmit(e)}
        noValidate
      >
        <label htmlFor="pantry-label" className="mb-1 block text-sm text-blue-100/80">
          Add item
        </label>
        <div className="flex items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40">
              <Plus className="size-4" />
            </span>
            <input
              id="pantry-label"
              name="label"
              type="text"
              value={label}
              disabled={adding}
              onChange={(e) => {
                setLabel(e.target.value);
                if (addError) setAddError(undefined);
              }}
              placeholder="e.g. Eggs"
              className={cn(
                inputClass,
                addError ? "border-red-400/60 focus:ring-red-400" : "border-white/20 focus:ring-purple-400",
              )}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={adding}
            className="h-auto shrink-0 self-stretch rounded-lg bg-purple-600 px-4 text-white hover:bg-purple-500"
          >
            {adding ? (
              <span className="flex items-center gap-2">
                <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Adding...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Plus className="size-3.5" />
                Add
              </span>
            )}
          </Button>
        </div>
        {addError ? (
          <p className="mt-1 flex items-center gap-1 text-xs text-red-300">
            <CircleAlert className="size-3" />
            {addError}
          </p>
        ) : null}
      </form>
    </section>
  );
}
