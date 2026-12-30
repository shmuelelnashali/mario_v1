/**
 * Column fill API: start the Run and read its counts.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { configureApiClient } from "@/shared/api/client";
import { suggestionsColumnFill } from "@/shared/api/generated";
import type { ColumnFillBody, RunResponse } from "@/shared/api/generated";

/** Start filling an enrichment column from a raw column; returns the run. */
export async function startColumnFill(
  datasetId: string,
  body: Required<ColumnFillBody>,
): Promise<RunResponse> {
  configureApiClient();
  const { data, error } = await suggestionsColumnFill({
    path: { datasetId },
    // One key per click: a retried request is the same fill, not a second one.
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body,
  });
  if (error || !data) {
    throw new Error("Column fill failed to start");
  }
  return data;
}

export type ColumnFillOutcome = { written: number; skipped: number };

/** The counts a finished fill reports; throws if it did not complete. */
export function columnFillOutcome(run: RunResponse): ColumnFillOutcome {
  if (run.status !== "completed") {
    throw new Error(run.error_message ?? "Column fill did not complete");
  }
  const count = (key: string) => {
    const value = run.result?.[key];
    return typeof value === "number" ? value : 0;
  };
  return { written: count("written"), skipped: count("skipped") };
}
