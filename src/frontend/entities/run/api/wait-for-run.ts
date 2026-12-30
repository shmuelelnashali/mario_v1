/**
 * Follow a tracked Run to its end by polling it (column fill, selection edit,
 * validation, …).
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { configureApiClient } from "@/shared/api/client";
import { getRun } from "@/shared/api/generated";
import type { RunResponse } from "@/shared/api/generated";

const FINAL_STATUSES = new Set<RunResponse["status"]>([
  "completed",
  "failed",
  "cancelled",
]);

/** Poll a run until it ends, reporting its progress (0–100) on the way. */
export async function waitForRun(
  runId: string,
  options: { onProgress: (progress: number) => void; intervalMs?: number },
): Promise<RunResponse> {
  configureApiClient();
  const intervalMs = options.intervalMs ?? 700;
  for (;;) {
    const { data, error } = await getRun({ path: { runId } });
    if (error || !data) {
      throw new Error("Failed to load run");
    }
    if (FINAL_STATUSES.has(data.status)) {
      return data;
    }
    options.onProgress(data.progress);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
