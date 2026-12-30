"use client";

import { useEffect, useState } from "react";

import { parseRunEvent } from "../lib/parse-run-event";
import type { RunProgressState } from "./run-progress";

type SseSnapshot = {
  runId: string;
  progress: RunProgressState;
};

export function useRunSse(runId: string | null): RunProgressState | null {
  const [snapshot, setSnapshot] = useState<SseSnapshot | null>(null);

  useEffect(() => {
    if (!runId) {
      return;
    }
    const source = new EventSource(`/api/runs/${runId}/events`, {
      withCredentials: true,
    });
    const onMessage = (event: MessageEvent<string>) => {
      const next = parseRunEvent(event.data);
      if (next) {
        setSnapshot({ runId, progress: next });
      }
    };
    source.addEventListener("progress", onMessage);
    source.addEventListener("completed", onMessage);
    source.addEventListener("failed", onMessage);
    source.onerror = () => {
      source.close();
    };
    return () => {
      source.close();
    };
  }, [runId]);

  // Drop stale events from a previous runId without resetting in the effect.
  if (!runId || snapshot?.runId !== runId) {
    return null;
  }
  return snapshot.progress;
}
