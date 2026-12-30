/**
 * Validation run API: whether the stored results match the current rules,
 * re-check every row of a Dataset, and read the counts the run reports.
 * Docs (Hebrew): docs/validation.md
 */
import { configureApiClient } from "@/shared/api/client";
import {
  datasetValidationRun,
  datasetValidationState,
} from "@/shared/api/generated";
import type { RunResponse } from "@/shared/api/generated";

export type ValidationState = {
  /** The results do not match the catalog's current rules. */
  isStale: boolean;
  /** A validate run already in progress, to wait for. */
  activeRunId: string | null;
};

/** Whether the Dataset needs a re-check (or one is already going). */
export async function getValidationState(
  datasetId: string,
): Promise<ValidationState> {
  configureApiClient();
  const { data, error } = await datasetValidationState({
    path: { datasetId },
  });
  if (error || !data) {
    throw new Error("Validation state failed to load");
  }
  return { isStale: data.is_stale, activeRunId: data.active_run_id };
}

/** Start the validation run; returns the run to wait for. */
export async function startValidationRun(
  datasetId: string,
): Promise<RunResponse> {
  configureApiClient();
  const { data, error } = await datasetValidationRun({
    path: { datasetId },
    // One key per click: a retried request is the same run, not a second one.
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  if (error || !data) {
    throw new Error("Validation run failed to start");
  }
  return data;
}

export type ValidationOutcome = {
  errors: number;
  warnings: number;
  valid: number;
  unassigned: number;
};

/** The counts a finished validation run reports; throws if it failed. */
export function validationOutcome(run: RunResponse): ValidationOutcome {
  if (run.status !== "completed") {
    throw new Error(run.error_message ?? "Validation run did not complete");
  }
  const count = (key: keyof ValidationOutcome) => {
    const value = run.result?.[key];
    return typeof value === "number" ? value : 0;
  };
  return {
    errors: count("errors"),
    warnings: count("warnings"),
    valid: count("valid"),
    unassigned: count("unassigned"),
  };
}
