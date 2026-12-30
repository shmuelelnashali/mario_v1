import "server-only";

import {
  updateWorkRows,
  type StagingPair,
  type WorkRow,
} from "@/core/physical";
import type { SelectionRound } from "@/core/query";
import {
  canAssignTable,
  targetTableOfTopValue,
} from "@/modules/standards/public";
import { rerunRulesForRows } from "@/modules/rules/public";

import * as repo from "../repository";
import { planTargetChange, type TargetChange } from "./assign-target";
import type { DatasetRowsContext } from "./rows-context";

/** Rows read and written per round trip when a selection is assigned. */
const ASSIGN_BATCH = 500;

type InferContext = Pick<
  DatasetRowsContext,
  "trees" | "identityByTable" | "fieldMetas" | "fieldKeys"
>;

function hierarchyValues(
  fields: Record<string, string | null>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, value ?? ""]),
  );
}

/**
 * Assign an unassigned row to the target table the top of its hierarchy (A)
 * belongs to, exactly as a manual assignment would. Null when the row is
 * assigned or sent already, or A does not name one table.
 */
export function planInferredTarget(
  ctx: InferContext,
  row: WorkRow,
): TargetChange | null {
  if (row.target_table_id || row.sent_at) return null;
  const targetTableId = targetTableOfTopValue({
    trees: ctx.trees,
    values: hierarchyValues(row.fields),
  });
  if (
    !targetTableId ||
    !canAssignTable(ctx.identityByTable, targetTableId, ctx.fieldKeys)
  ) {
    return null;
  }
  return planTargetChange({
    row,
    targetTableId,
    trees: ctx.trees,
    identityByTable: ctx.identityByTable,
    fieldMetas: ctx.fieldMetas,
    fieldKeys: ctx.fieldKeys,
  });
}

/**
 * After an edit of the selection: assign each selected row that is still
 * unassigned and whose top hierarchy value now names a table. Returns the ids
 * assigned; their suggestions run again for the new table.
 */
export async function assignSelectionByHierarchy(input: {
  ctx: DatasetRowsContext;
  pair: StagingPair;
  rounds: readonly SelectionRound[];
}): Promise<string[]> {
  const { ctx, pair, rounds } = input;
  const assigned: string[] = [];
  let afterRowId: string | null = null;
  for (;;) {
    const rows = await repo.listSelectedUnassignedRows(pair, {
      rounds,
      fieldKeys: ctx.fieldKeys,
      afterRowId,
      limit: ASSIGN_BATCH,
    });
    const updates = rows.flatMap((row) => {
      const change = planInferredTarget(ctx, row);
      return change ? [change.update] : [];
    });
    const applied = await updateWorkRows({ workTable: ctx.workTable, updates });
    assigned.push(...applied);
    const last = rows.at(-1);
    if (!last || rows.length < ASSIGN_BATCH) break;
    afterRowId = last.row_id;
  }
  if (assigned.length > 0) {
    await rerunRulesForRows({
      datasetId: ctx.dataset.id,
      rowIds: assigned,
    });
  }
  return assigned;
}
