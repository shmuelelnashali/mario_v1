/**
 * A thin bar at the top of the page while a Run is followed. It floats over
 * the page and takes no clicks, so the page stays usable under it.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import { useRunTracker } from "../model/run-tracker";

export function RunProgressBar() {
  const { current } = useRunTracker();
  if (!current) {
    return null;
  }
  const percent = Math.round(current.progress);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center p-2">
      <div className="bg-background/95 w-96 max-w-full rounded-md border px-3 py-2 shadow-md">
        <div className="mb-1 flex justify-between gap-2 text-xs">
          <span className="truncate">{current.label}</span>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label={current.label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="bg-muted h-1.5 overflow-hidden rounded-full"
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
