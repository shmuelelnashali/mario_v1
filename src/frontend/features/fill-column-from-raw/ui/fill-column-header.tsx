/**
 * Header of a mapped enrichment column: the whole header cell opens the
 * fill-from-raw dialog. Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import type { CustomInnerHeaderProps } from "ag-grid-react";
import { useEffect, useState } from "react";

import { copy } from "@/shared/copy";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

// The grid's own buttons in the header: they keep their job (filter, column
// menu, resize) and neither open the dialog nor show the tooltip.
const HEADER_CONTROLS = [
  ".ag-header-cell-filter-button",
  ".ag-header-cell-menu-button",
  ".ag-header-cell-resize",
].join(", ");

function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(HEADER_CONTROLS) !== null;
}

export type FillColumnHeaderParams = {
  /** The column has a recorded mapping: its name is drawn in the accent color. */
  isMapped: boolean;
  /** Open the fill dialog for this column. */
  onOpen: () => void;
};

type FillColumnHeaderProps = CustomInnerHeaderProps & FillColumnHeaderParams;

/**
 * Takes the place of the header's text (AG Grid's inner header), so the grid
 * keeps drawing the filter and menu buttons beside it. The click and the hover
 * are read on the whole header cell (eGridHeader), not on the text alone.
 */
export function FillColumnHeader({
  displayName,
  eGridHeader,
  isMapped,
  onOpen,
}: FillColumnHeaderProps) {
  const [isHovered, setIsHovered] = useState(false);

  // The header cell is AG Grid's element, outside React: listen on it directly.
  useEffect(() => {
    const open = (event: MouseEvent) => {
      if (event.button !== 0 || onControl(event.target)) {
        return;
      }
      setIsHovered(false);
      onOpen();
    };
    const openFromKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Enter" && event.target === eGridHeader) {
        onOpen();
      }
    };
    const hover = (event: PointerEvent) => {
      setIsHovered(!onControl(event.target));
    };
    const leave = () => {
      setIsHovered(false);
    };
    eGridHeader.addEventListener("click", open);
    eGridHeader.addEventListener("keydown", openFromKeyboard);
    eGridHeader.addEventListener("pointerover", hover);
    eGridHeader.addEventListener("pointerleave", leave);
    return () => {
      eGridHeader.removeEventListener("click", open);
      eGridHeader.removeEventListener("keydown", openFromKeyboard);
      eGridHeader.removeEventListener("pointerover", hover);
      eGridHeader.removeEventListener("pointerleave", leave);
    };
  }, [eGridHeader, onOpen]);

  return (
    <Tooltip open={isHovered}>
      <TooltipTrigger asChild>
        <span
          className={
            isMapped
              ? "block truncate font-semibold text-blue-600 dark:text-blue-400"
              : "block truncate"
          }
        >
          {displayName}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {isMapped
          ? copy.processing.fillColumn.headerTooltipMapped
          : copy.processing.fillColumn.headerTooltip}
      </TooltipContent>
    </Tooltip>
  );
}
