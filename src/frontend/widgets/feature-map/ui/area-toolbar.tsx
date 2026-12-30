"use client";

import { PencilLine, X } from "lucide-react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const text = copy.map.area;

type AreaToolbarProps = {
  isDrawing: boolean;
  hasArea: boolean;
  /** Why the last area was not applied; null when nothing went wrong. */
  error: string | null;
  onDrawToggle: () => void;
  onClear: () => void;
};

/**
 * Over the map's top corner: start (or cancel) drawing an area, and drop the
 * one in force. The zoom buttons hold the other corner.
 */
export function AreaToolbar({
  isDrawing,
  hasArea,
  error,
  onDrawToggle,
  onClear,
}: AreaToolbarProps) {
  return (
    <div className="absolute start-2 top-2 z-10 flex flex-col items-start gap-1">
      <div className="flex gap-1">
        <Button
          type="button"
          size="sm"
          variant={isDrawing ? "default" : "secondary"}
          aria-pressed={isDrawing}
          onClick={onDrawToggle}
        >
          <PencilLine aria-hidden="true" />
          {isDrawing ? text.cancel : text.draw}
        </Button>
        {hasArea && !isDrawing && (
          <Button type="button" size="sm" variant="secondary" onClick={onClear}>
            <X aria-hidden="true" />
            {text.clear}
          </Button>
        )}
      </div>
      {isDrawing && (
        <p className="bg-background/90 rounded px-2 py-1 text-xs shadow">
          {text.drawHint}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="bg-background/90 text-destructive rounded px-2 py-1 text-xs shadow"
        >
          {error}
        </p>
      )}
    </div>
  );
}
