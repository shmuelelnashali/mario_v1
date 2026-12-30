"use client";

import type { IHeaderParams } from "ag-grid-community";
import { useSyncExternalStore } from "react";

import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

import type { SelectionStore, SelectionView } from "../model/selection-store";

import { GridCheckbox } from "./grid-checkbox";

export type SelectionGridContext = { selection: SelectionStore };

const text = copy.processing.selection;

const masterBoxClass = cn(
  "[--ag-checkbox-unchecked-border-color:var(--foreground)]",
  "[--ag-checkbox-checked-background-color:var(--foreground)]",
  "[--ag-checkbox-checked-border-color:var(--foreground)]",
  "[--ag-checkbox-indeterminate-background-color:var(--foreground)]",
  "[--ag-checkbox-indeterminate-border-color:var(--foreground)]",
  // The focus ring too: AG Grid's own (ag-stack's default: 3px spread, the
  // colour half mixed onto the background), in the text colour, not the blue.
  "[--ag-focus-shadow:0_0_0_3px_color-mix(in_srgb,var(--foreground)_50%,var(--ag-background-color))]",
);

function titleOf({ headerState, summary }: SelectionView): string {
  if (summary?.matching === 0) {
    return text.nothingMatching;
  }
  if (headerState === "all") {
    return text.allSelected;
  }
  if (headerState === "some" && summary) {
    return `${text.someSelectedPrefix} ${summary.selectedMatching.toLocaleString()} ${text.someSelectedJoin} ${summary.matching.toLocaleString()} — ${text.someSelectedSuffix}`;
  }
  return text.selectAllMatching;
}

/**
 * The selection column's header: a three-state box over the filter on
 * screen. Empty or partial → a press selects every matching row (loaded or
 * not); full → a press unselects that filter's rows and leaves other rounds.
 */
export function SelectHeader({
  context,
}: IHeaderParams<unknown, SelectionGridContext>) {
  const { selection } = context;
  const view = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getSnapshot,
  );
  const title = titleOf(view);
  // Nothing matches → nothing to act on. A write in flight locks nothing:
  // presses are queued in order (useDatasetSelection).
  const isDisabled = view.summary?.matching === 0;
  return (
    <Tooltip>
      {/* On the wrapper, not the input: a disabled input fires no pointer
          events, and "nothing matches" is exactly when the hint matters. */}
      <TooltipTrigger asChild>
        <div className="flex w-full items-center justify-center">
          <GridCheckbox
            label={title}
            checked={view.headerState === "all"}
            indeterminate={view.headerState === "some"}
            disabled={isDisabled}
            // The master box moves every matching row, not one: it wears the
            // text color instead of the accent, in the same shape.
            className={masterBoxClass}
            onChange={() => {
              // Read at click time from the store: a direction captured at
              // render could be one count behind.
              selection.getSnapshot().actions.toggleAll();
            }}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent>{title}</TooltipContent>
    </Tooltip>
  );
}
