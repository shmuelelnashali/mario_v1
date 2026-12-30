"use client";

import { InfoIcon } from "lucide-react";
import { useState } from "react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

const text = copy.processing.rowStatus;

/**
 * The team lead's note on a returned row, behind an info icon. It opens on a
 * click, not on hover: the icon sits among buttons the pointer crosses all
 * the time. A click elsewhere, Escape or leaving the icon closes it.
 */
export function RowNote({ note }: { note: string }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Tooltip
      open={isOpen}
      onOpenChange={(open) => {
        // Hover asks to open too; only the click below may.
        if (!open) setIsOpen(false);
      }}
    >
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          // Amber and a size up from the other icons: a note asks to be read.
          className="size-5 cursor-pointer rounded-full text-amber-600 hover:bg-amber-100 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-900/40"
          aria-label={text.noteHint}
          onClick={(event) => {
            // The trigger's own click closes the tooltip: keep this one's.
            event.preventDefault();
            setIsOpen((open) => !open);
          }}
        >
          <InfoIcon className="size-4" strokeWidth={2.5} />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="whitespace-pre-line">
        {`${text.noteHint}: ${note}`}
      </TooltipContent>
    </Tooltip>
  );
}
