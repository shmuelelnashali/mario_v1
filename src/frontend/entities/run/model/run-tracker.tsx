/**
 * The page's running Run, followed in the background: a popup that starts one
 * closes at once, and a progress bar on the page shows how far it got.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import { createContext, use, useState } from "react";
import type { ReactNode } from "react";

import type { RunResponse } from "@/shared/api/generated";

import { waitForRun } from "../api/wait-for-run";

/** The Run the page follows: what it does and how far it got (0–100). */
export type TrackedRun = { label: string; progress: number };

export type RunTracker = {
  /** The Run being followed; null when none is. */
  current: TrackedRun | null;
  /** A Run is being followed: the server takes one at a time per Dataset. */
  isBusy: boolean;
  /** Follow a started Run to its end, showing it on the page meanwhile. */
  track: (runId: string, label: string) => Promise<RunResponse>;
};

const RunTrackerContext = createContext<RunTracker | null>(null);

/** Without a provider a Run is still followed, only not shown. */
const UNSHOWN: RunTracker = {
  current: null,
  isBusy: false,
  track: (runId) => waitForRun(runId, { onProgress: () => {} }),
};

export function RunTrackerProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<TrackedRun | null>(null);

  const track = async (runId: string, label: string) => {
    setCurrent({ label, progress: 0 });
    try {
      return await waitForRun(runId, {
        onProgress: (progress) => {
          setCurrent({ label, progress });
        },
      });
    } finally {
      setCurrent(null);
    }
  };

  return (
    <RunTrackerContext value={{ current, isBusy: current !== null, track }}>
      {children}
    </RunTrackerContext>
  );
}

export function useRunTracker(): RunTracker {
  return use(RunTrackerContext) ?? UNSHOWN;
}
