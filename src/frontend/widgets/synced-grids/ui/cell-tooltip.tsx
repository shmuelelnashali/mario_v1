"use client";

/**
 * The grid's one tooltip: the app's own (shared/ui/tooltip), opened above the
 * hovered cell. Its trigger is an empty box laid over that cell, so the
 * tooltip is placed, and points, exactly as it does anywhere else.
 */
import { createPortal } from "react-dom";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

import type { TooltipCell } from "../model/use-cell-tooltip";

type CellTooltipProps = {
  cell: TooltipCell | null;
  isOpen: boolean;
  onClose: () => void;
};

export function CellTooltip({ cell, isOpen, onClose }: CellTooltipProps) {
  if (!cell) return null;
  const { rect } = cell;
  return (
    <Tooltip
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {createPortal(
        <TooltipTrigger asChild>
          <span
            aria-hidden
            className="pointer-events-none fixed"
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }}
          />
        </TooltipTrigger>,
        document.body,
      )}
      <TooltipContent className="whitespace-pre-line">
        {cell.text}
      </TooltipContent>
    </Tooltip>
  );
}
