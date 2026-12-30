"use client";

/**
 * Keeps the Dataset's validation marks in step with its catalog's rules.
 * When the page opens, it asks the server whether the stored results are
 * stale (the rules changed, or the Dataset was never checked) and, if so,
 * re-checks every row on its own. "בדיקה מחדש" does the same on demand.
 * Docs (Hebrew): docs/validation.md
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  getValidationState,
  startValidationRun,
  validationOutcome,
  type ValidationOutcome,
} from "@/entities/dataset";
import { waitForRun } from "@/entities/run";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const text = copy.processing.validation;

type RevalidateButtonProps = {
  datasetId: string;
  /** Called when a run finished, so the grids reload the results. */
  onDone: () => void;
};

function announce(outcome: ValidationOutcome) {
  toast.success(
    text.rerunDone
      .replace("{errors}", String(outcome.errors))
      .replace("{warnings}", String(outcome.warnings))
      .replace("{valid}", String(outcome.valid)),
  );
}

export function RevalidateButton({ datasetId, onDone }: RevalidateButtonProps) {
  const [progress, setProgress] = useState(0);

  async function runAndWait(runId: string): Promise<ValidationOutcome> {
    setProgress(0);
    const outcome = validationOutcome(
      await waitForRun(runId, { onProgress: setProgress }),
    );
    announce(outcome);
    onDone();
    return outcome;
  }

  // On page open: re-check only when the stored results are out of date.
  const sync = useQuery({
    queryKey: ["dataset-validation-sync", datasetId],
    queryFn: async () => {
      const state = await getValidationState(datasetId);
      const runId =
        state.activeRunId ??
        (state.isStale ? (await startValidationRun(datasetId)).id : null);
      if (!runId) return null;
      try {
        return await runAndWait(runId);
      } catch {
        toast.error(text.rerunFailed);
        return null;
      }
    },
    // Once per page open; a later visit asks again.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const rerun = useMutation({
    mutationFn: async () =>
      runAndWait((await startValidationRun(datasetId)).id),
    onError: () => {
      toast.error(text.rerunFailed);
    },
  });

  const isRunning = sync.isFetching || rerun.isPending;
  return (
    <Button
      disabled={isRunning}
      onClick={() => rerun.mutate()}
      size="sm"
      title={text.rerunHint}
      type="button"
      variant="outline"
    >
      {isRunning
        ? text.rerunning.replace("{progress}", String(Math.round(progress)))
        : text.rerun}
    </Button>
  );
}
