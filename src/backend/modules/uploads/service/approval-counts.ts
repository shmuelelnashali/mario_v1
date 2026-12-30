import "server-only";

import { countWorkApproval, resolveStagingPair } from "@/core/physical";

export type ApprovalCounts = {
  approved_count: number | null;
  in_progress_count: number | null;
};

/** Count approved vs open work rows. Null when no Dataset has a work table yet. */
export async function approvalCountsForDatasets(
  datasetIds: readonly string[],
): Promise<ApprovalCounts> {
  let approved = 0;
  let inProgress = 0;
  let hasWorkTable = false;
  for (const datasetId of datasetIds) {
    const pair = await resolveStagingPair(datasetId);
    if (!pair) {
      continue;
    }
    hasWorkTable = true;
    const counts = await countWorkApproval(pair.enrichmentTable);
    approved += counts.approved;
    inProgress += counts.inProgress;
  }
  if (!hasWorkTable) {
    return { approved_count: null, in_progress_count: null };
  }
  return { approved_count: approved, in_progress_count: inProgress };
}
