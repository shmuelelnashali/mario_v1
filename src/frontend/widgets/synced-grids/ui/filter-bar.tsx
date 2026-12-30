"use client";

import { PencilLine, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import type { SelectionStore } from "@/features/select-dataset-rows";
import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

const text = copy.processing.filterBar;

/** One column's filter, already in words (describeColumnFilter). */
export type FilterChipItem = {
  /** The grid column id (`filter_id`, or `mario_id`): what ✕ removes. */
  key: string;
  column: string;
  clauses: string[];
  join: string;
};

type FilterBarProps = {
  chips: FilterChipItem[];
  hasArea: boolean;
  /** For the "X תואמות" count: the header box's summary, already fetched. */
  selection: SelectionStore;
  onRemoveFilter: (key: string) => void;
  onRemoveArea: () => void;
  onClearAll: () => void;
};

/**
 * What narrows the grids — a chip per column filter, and the area drawn on
 * the map — and nothing to edit: the editors live in the column headers and
 * on the map, where the user already is. Everything here is removed the same
 * way, by the chip's ✕.
 */
export function FilterBar({
  chips,
  hasArea,
  selection,
  onRemoveFilter,
  onRemoveArea,
  onClearAll,
}: FilterBarProps) {
  const count = chips.length + (hasArea ? 1 : 0);
  return (
    <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground font-medium">{text.label}</span>
      {count === 0 && (
        <span className="text-muted-foreground">{text.none}</span>
      )}
      {chips.map((chip) => {
        // One sentence: a pair joined by "או" reads as one filter, not two.
        const sentence = chip.clauses.join(` ${chip.join} `);
        return (
          <FilterChip
            key={chip.key}
            title={`${chip.column} ${sentence}`}
            removeLabel={text.removeFilter}
            onRemove={() => {
              onRemoveFilter(chip.key);
            }}
          >
            <b className="text-foreground font-semibold">{chip.column}</b>
            <span className="truncate">{sentence}</span>
          </FilterChip>
        );
      })}
      {hasArea && (
        // Amber and dashed, like the area's outline on the map.
        <FilterChip
          tone="amber"
          removeLabel={text.removeArea}
          onRemove={onRemoveArea}
        >
          <PencilLine className="size-3.5" aria-hidden="true" />
          {text.area}
        </FilterChip>
      )}
      {count > 0 && <MatchingCount selection={selection} />}
      {count > 1 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={onClearAll}
            >
              {text.clearAll}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{text.clearAllHint}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

/**
 * Its own component, subscribed to the selection store: the store publishes
 * after every render of the grids, so the grids themselves must not listen.
 */
function MatchingCount({ selection }: { selection: SelectionStore }) {
  const view = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getSnapshot,
  );
  const isCounting = view.summary === null || view.counting;
  return (
    <span className="bg-primary text-primary-foreground rounded-full px-2.5 py-0.5 font-bold whitespace-nowrap tabular-nums">
      {isCounting
        ? text.counting
        : `${view.summary?.matching.toLocaleString() ?? 0} ${text.matching}`}
    </span>
  );
}

type FilterChipProps = {
  tone?: "amber";
  /** The whole filter as one sentence, on hover: the chip may truncate it. */
  title?: string;
  removeLabel: string;
  onRemove: () => void;
  children: ReactNode;
};

function FilterChip({
  tone,
  title,
  removeLabel,
  onRemove,
  children,
}: FilterChipProps) {
  const body = (
    <span className="inline-flex min-w-0 items-center gap-1">{children}</span>
  );
  // Two siblings, never a tooltip inside a tooltip: nested Radix tooltips
  // open together. The ✕ is named by its aria-label.
  return (
    <span
      className={cn(
        "inline-flex max-w-[260px] items-center gap-1 rounded-full border py-0.5 ps-2.5 pe-0.5 whitespace-nowrap",
        tone === "amber"
          ? "border-dashed border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          : "bg-background text-muted-foreground",
      )}
    >
      {title ? (
        <Tooltip>
          <TooltipTrigger asChild>{body}</TooltipTrigger>
          <TooltipContent>{title}</TooltipContent>
        </Tooltip>
      ) : (
        body
      )}
      <Button
        variant="ghost"
        size="icon-xs"
        className="hover:bg-destructive/10 hover:text-destructive size-5 rounded-full text-current"
        aria-label={removeLabel}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </span>
  );
}
