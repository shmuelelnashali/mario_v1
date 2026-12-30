"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchRun, runQueryKey } from "../api/runs";
import { isTerminalRunStatus } from "../lib/parse-run-event";
import { mergeRunProgress } from "./merge-run-progress";
import { useRunSse } from "./use-run-sse";

export function useRunProgress(runId: string | null) {
  const sseState = useRunSse(runId);

  const query = useQuery({
    queryKey: runId ? runQueryKey(runId) : ["runs", "idle"],
    queryFn: () => {
      if (!runId) {
        return Promise.reject(new Error("runId required"));
      }
      return fetchRun(runId);
    },
    enabled: Boolean(runId),
    refetchInterval: (current) => {
      if (isTerminalRunStatus(current.state.data?.status) || sseState) {
        return false;
      }
      return 1500;
    },
  });

  return mergeRunProgress(sseState, query.data ?? null, query.isLoading);
}
