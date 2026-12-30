/** Approval API: send the selected rows to the team lead, approve sent rows. */
import { configureApiClient } from "@/shared/api/client";
import {
  datasetsRowsApprove,
  datasetsRowsReopen,
  datasetsRowsReturn,
  datasetsRowsSend,
  datasetsRowsWithdraw,
  datasetsSendSelection,
} from "@/shared/api/generated";

import { SelectionChangedError } from "./cells";

/** Send the selected rows that are ready; the others are skipped. */
export async function sendSelection(
  datasetId: string,
  expectedSelected: number,
): Promise<{ sent: number; skipped: number }> {
  configureApiClient();
  const result = await datasetsSendSelection({
    path: { datasetId },
    body: { expected_selected: expectedSelected },
  });
  if (result.response.status === 409) {
    throw new SelectionChangedError();
  }
  if (result.error || !result.data) {
    throw new Error("Failed to send the selected rows");
  }
  return { sent: result.data.changed, skipped: result.data.skipped };
}

/** Send rows that are full to the team lead. Returns how many were sent. */
export async function sendRows(
  datasetId: string,
  rowIds: string[],
): Promise<number> {
  configureApiClient();
  const result = await datasetsRowsSend({
    path: { datasetId },
    body: { row_ids: rowIds },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to send the rows");
  }
  return result.data.changed;
}

/** Take sent rows back for editing. Returns how many came back. */
export async function withdrawRows(
  datasetId: string,
  rowIds: string[],
): Promise<number> {
  configureApiClient();
  const result = await datasetsRowsWithdraw({
    path: { datasetId },
    body: { row_ids: rowIds },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to take the rows back");
  }
  return result.data.changed;
}

/** Undo an approval (team lead only). Returns how many wait again. */
export async function reopenRows(
  datasetId: string,
  rowIds: string[],
): Promise<number> {
  configureApiClient();
  const result = await datasetsRowsReopen({
    path: { datasetId },
    body: { row_ids: rowIds },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to undo the approval");
  }
  return result.data.changed;
}

/**
 * Approve sent rows (team lead only). Rows with an empty field are not
 * approved, and counted as `incomplete`.
 */
export async function approveRows(
  datasetId: string,
  rowIds: string[],
): Promise<{ approved: number; incomplete: number }> {
  configureApiClient();
  const result = await datasetsRowsApprove({
    path: { datasetId },
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: { row_ids: rowIds },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to approve the rows");
  }
  return {
    approved: result.data.changed,
    incomplete: Number(result.data.details?.incomplete ?? 0),
  };
}

/** Send rows back to the editor with a note (team lead only). */
export async function returnRows(
  datasetId: string,
  rowIds: string[],
  note: string,
): Promise<number> {
  configureApiClient();
  const result = await datasetsRowsReturn({
    path: { datasetId },
    body: { row_ids: rowIds, note },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to return the rows");
  }
  return result.data.changed;
}
