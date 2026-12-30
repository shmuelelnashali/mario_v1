import type { KeyboardEvent, ReactNode } from "react";

import { cn } from "@/shared/lib/utils";
import { DATA_TABLE_BODY_OFFSET_CLASS } from "@/shared/ui/data-table/data-table";

type FieldsSplitViewProps = {
  table: ReactNode;
  /** The opened field's card; `null` while nothing is selected. */
  details: ReactNode | null;
  onClose: () => void;
};

/**
 * Table at a fixed ~40% of the width, the field's card opens right beside it
 * (stacked below on narrow screens) without covering the page. On wide screens
 * both take the height left in the (fixed height, flex column) parent and
 * scroll separately.
 */
export function FieldsSplitView({
  table,
  details,
  onClose,
}: FieldsSplitViewProps) {
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape" && details !== null) {
      onClose();
    }
  }

  return (
    <div
      className="flex flex-col gap-6 xl:min-h-96 xl:flex-1 xl:flex-row xl:items-stretch"
      onKeyDown={closeOnEscape}
    >
      <div className="flex h-[70svh] w-full flex-col xl:h-auto xl:min-h-0 xl:w-2/5 xl:max-w-2/5 xl:min-w-104 xl:shrink-0">
        {table}
      </div>
      {details ? (
        <div
          className={cn(
            // p-px: the scroll container would otherwise clip the card's outline.
            "w-full min-w-0 p-px xl:min-h-0 xl:max-w-xl xl:flex-1 xl:overflow-y-auto",
            DATA_TABLE_BODY_OFFSET_CLASS,
          )}
        >
          {details}
        </div>
      ) : null}
    </div>
  );
}
