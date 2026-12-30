/**
 * A selection edit as a tracked Run: one value into a column of every
 * selected row, with progress. Docs (Hebrew): docs/enrichment-editing.md
 */
import "server-only";

import { requireIdempotencyKey } from "@/core/http/idempotency";
import {
  executeSelectionEdit,
  prepareSelectionEdit,
} from "@/modules/datasets/public";
import type { SelectionCellsBody } from "@/modules/datasets/public";
import { createOrReuseRun, type RunDto } from "@/modules/runs/public";

/**
 * Check the edit now (a wrong field, table or selection size is an error
 * response, not a failed run), then write it in the background.
 */
export async function startSelectionEditRun(
  request: Request,
  input: { datasetId: string; body: SelectionCellsBody },
): Promise<{ dto: RunDto; created: boolean }> {
  const job = await prepareSelectionEdit(request, input.datasetId, input.body);
  return createOrReuseRun({
    userId: job.ctx.userId,
    operationType: "selection_edit",
    datasetId: input.datasetId,
    idempotencyKey: requireIdempotencyKey(request),
    requestBody: input.body,
    execute: async ({ checkpoint }) => ({
      ...(await executeSelectionEdit(job, checkpoint)),
      kind: "selection_edit",
    }),
  });
}
