import "server-only";

import {
  deleteWorkRow,
  duplicateWorkRow,
  type DuplicatePlan,
  type WorkRow,
} from "@/core/physical";
import { rerunRulesForRows } from "@/modules/rules/public";

import type {
  DuplicateLineEndBody,
  RowActionResult,
  RowSelectionBody,
  SetTargetTableBody,
} from "../schemas";
import { applyTargetChange } from "./assign-target";
import { refreshEntityStatus } from "./entity-status";
import { rowsSharingValues } from "./revalidate";
import { lastPointWkt } from "./geometry";
import {
  loadRowsById,
  loadRowsContext,
  type DatasetRowsContext,
} from "./rows-context";
import { assertAssignableTable } from "./target-cell";

type Scope = { request: Request; datasetId: string };

export async function setTargetTable(
  scope: Scope,
  body: SetTargetTableBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(scope.request, {
    datasetId: scope.datasetId,
    access: "draft",
  });
  await assertAssignableTable(ctx, body.target_table_id);

  const rows = await loadRowsById(ctx, body.row_ids);
  const changedIds: string[] = [];
  let skipped = 0;
  for (const rowId of body.row_ids) {
    const row = rows.get(rowId);
    if (!row || row.sent_at) {
      skipped += 1;
      continue;
    }
    const applied = await applyTargetChange({
      workTable: ctx.workTable,
      row,
      targetTableId: body.target_table_id,
      trees: ctx.trees,
      identityByTable: ctx.identityByTable,
      fieldMetas: ctx.fieldMetas,
      fieldKeys: ctx.fieldKeys,
    });
    if (applied) changedIds.push(rowId);
    else skipped += 1;
  }
  await afterTargetChange({
    datasetId: scope.datasetId,
    targetTableId: body.target_table_id,
    changedIds,
  });
  // After the fills, so the check sees the values they filled.
  await refreshEntityStatus({ ...ctx, rowIds: changedIds });
  return { changed: changedIds.length, skipped };
}

/**
 * Rows that got a table are filled. Their validation (and that of rows that
 * lost their table) is redone after, with the entity status.
 */
async function afterTargetChange(input: {
  datasetId: string;
  targetTableId: string | null;
  changedIds: string[];
}): Promise<void> {
  if (input.changedIds.length === 0 || !input.targetTableId) return;
  await rerunRulesForRows({
    datasetId: input.datasetId,
    rowIds: input.changedIds,
  });
}

export async function removeCopies(
  scope: Scope,
  body: RowSelectionBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(scope.request, {
    datasetId: scope.datasetId,
    access: "draft",
  });
  const rows = await loadRowsById(ctx, body.row_ids);
  const deletedIds: string[] = [];
  let skipped = 0;
  const survivors = new Set<string>();
  for (const rowId of body.row_ids) {
    const row = rows.get(rowId);
    if (!row || row.sent_at || row.instance_no <= 0) {
      skipped += 1;
      continue;
    }
    await deleteWorkRow({ workTable: ctx.workTable, rowId });
    deletedIds.push(rowId);
    // Their duplicates may stop being ones: re-check the rows left behind.
    for (const sibling of await rowsSharingValues(ctx, row)) {
      survivors.add(sibling);
    }
  }
  // A deleted row's validation went with it (it is stored on the row).
  await refreshEntityStatus({ ...ctx, rowIds: [...survivors] });
  return { changed: deletedIds.length, skipped };
}

type DuplicateSkip = "skipped" | "not_line";

function planDuplicate(
  ctx: DatasetRowsContext,
  row: WorkRow,
  lineEnd: DuplicateLineEndBody | undefined,
): DuplicatePlan<DuplicateSkip> {
  if (row.sent_at) return { kind: "skip", reason: "skipped" };
  const identityFieldKey = row.target_table_id
    ? (ctx.identityByTable.get(row.target_table_id)?.toLowerCase() ?? null)
    : null;
  if (!lineEnd) return { kind: "copy", identityFieldKey };
  const point = lastPointWkt(row.fields[lineEnd.wkt_field_key] ?? "");
  if (!point) return { kind: "skip", reason: "not_line" };
  return {
    kind: "copy",
    identityFieldKey,
    uniqueOverride: { fieldKey: lineEnd.wkt_field_key, value: point },
  };
}

export async function duplicateRows(input: {
  scope: Scope;
  body: RowSelectionBody;
  lineEnd?: DuplicateLineEndBody;
}): Promise<RowActionResult> {
  const ctx = await loadRowsContext(input.scope.request, {
    datasetId: input.scope.datasetId,
    access: "draft",
  });
  const { lineEnd } = input;
  let created = 0;
  let skipped = 0;
  let notLine = 0;
  let alreadyExists = 0;
  const copies: string[] = [];
  for (const rowId of input.body.row_ids) {
    const outcome = await duplicateWorkRow({
      workTable: ctx.workTable,
      fieldKeys: ctx.fieldKeys,
      rowId,
      plan: (row) => planDuplicate(ctx, row, lineEnd),
      onCreated: (copyId) => copies.push(copyId),
    });
    if (outcome === "created") {
      created += 1;
      continue;
    }
    skipped += 1;
    if (outcome === "not_line") notLine += 1;
    if (outcome === "already_exists") alreadyExists += 1;
  }
  await refreshEntityStatus({ ...ctx, rowIds: copies });
  return {
    changed: created,
    skipped,
    created,
    details: { not_line: notLine, already_exists: alreadyExists },
  };
}
