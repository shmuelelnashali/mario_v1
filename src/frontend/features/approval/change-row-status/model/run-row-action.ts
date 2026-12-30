import { toast } from "sonner";

import {
  approveRows,
  reopenRows,
  sendRows,
  withdrawRows,
} from "@/entities/dataset";
import { copy } from "@/shared/copy";

import type { RowAction } from "./row-actions";

const text = copy.processing.rowStatus;

/** Move one row; true when it moved, otherwise why it did not. */
async function moveRow(
  datasetId: string,
  rowId: string,
  action: Exclude<RowAction, "return">,
): Promise<true | string> {
  switch (action) {
    case "send":
      return (await sendRows(datasetId, [rowId])) > 0 || text.notFull;
    case "withdraw":
      return (await withdrawRows(datasetId, [rowId])) > 0 || text.changed;
    case "reopen":
      return (await reopenRows(datasetId, [rowId])) > 0 || text.changed;
    case "approve": {
      const { approved, incomplete } = await approveRows(datasetId, [rowId]);
      if (approved > 0) return true;
      return incomplete > 0 ? text.notFull : text.changed;
    }
  }
}

/** Runs a row's button and says how it ended. */
export async function runRowAction(
  datasetId: string,
  rowId: string,
  action: Exclude<RowAction, "return">,
): Promise<void> {
  try {
    const outcome = await moveRow(datasetId, rowId, action);
    if (outcome === true) {
      toast.success(text.done[action]);
    } else {
      toast.error(outcome);
    }
  } catch {
    toast.error(text.failed);
  }
}
