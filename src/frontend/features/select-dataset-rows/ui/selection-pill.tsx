"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";

import { copy } from "@/shared/copy";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

import type { SelectionStore } from "../model/selection-store";

const text = copy.processing.selection;

/**
 * The whole selection's size — loaded rows or not, under any filter — and the
 * one way out that needs no filter: ✕ clears every round. The header box
 * cannot do that, since it only ever acts on the filter on screen.
 */
export function SelectionPill({ selection }: { selection: SelectionStore }) {
  const view = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getSnapshot,
  );
  if (view.error) {
    return (
      <span role="alert" className="text-destructive text-xs">
        {view.error}
      </span>
    );
  }
  const selected = view.summary?.selected ?? 0;
  if (selected === 0) {
    return null;
  }
  // Two tooltips side by side, never one inside the other: nested Radix
  // tooltips open together.
  return (
    <span className="bg-primary text-primary-foreground inline-flex items-center gap-1.5 rounded-full py-0.5 ps-2.5 pe-0.5 text-xs font-semibold tabular-nums">
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            {text.selectedCount} {selected.toLocaleString()}
          </span>
        </TooltipTrigger>
        <TooltipContent>{text.selectedCountHint}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex size-5 items-center justify-center rounded-full bg-black/15 hover:bg-black/30 disabled:opacity-50"
            aria-label={text.clearAll}
            onClick={() => {
              view.actions.clear();
            }}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{text.clearAll}</TooltipContent>
      </Tooltip>
    </span>
  );
}
