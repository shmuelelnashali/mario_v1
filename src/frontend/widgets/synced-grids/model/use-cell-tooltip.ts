/**
 * Which enrichment cell the grid's one tooltip is over: hovering a cell that
 * has validation messages opens it there; leaving the cell, or scrolling,
 * closes it. The last cell is kept while closing, so the tooltip fades out
 * where it was.
 */
import type { CellMouseOverEvent } from "ag-grid-community";
import { useState } from "react";

import type { DatasetRow } from "@/entities/dataset";

import { cellTooltip } from "../lib/validation-marks";

export type TooltipCell = {
  /** Where the cell is on screen. */
  rect: DOMRect;
  text: string;
};

function cellElement(event: Event | null | undefined): Element | null {
  const target = event?.target;
  return target instanceof Element ? target.closest(".ag-cell") : null;
}

export function useCellTooltip() {
  const [cell, setCell] = useState<TooltipCell | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const onCellMouseOver = ({
    colDef,
    data,
    event,
  }: CellMouseOverEvent<DatasetRow>) => {
    const text = cellTooltip(data, colDef.field);
    const element = cellElement(event);
    if (!text || !element) return;
    setCell({ rect: element.getBoundingClientRect(), text });
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
  };

  return { cell, isOpen, onCellMouseOver, close };
}
