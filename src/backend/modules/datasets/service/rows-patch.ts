import "server-only";

import {
  rowStageOf,
  type WorkRow,
  type WorkRowUpdate,
  type WritableStage,
} from "@/core/physical";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/core/errors";
import {
  applyChange,
  applyChangeUnion,
  isHierarchyField,
  isValidValueForType,
  optionsForUnion,
  optionsUnderAncestors,
  requireIfMatch,
} from "@/modules/standards/public";
import { rerunRulesForRows } from "@/modules/rules/public";

import type { PatchCellBody, PatchCellResponse } from "../schemas";
import { writeCellUpdate } from "./cell-write";
import { refreshEntityStatus } from "./entity-status";
import { planInferredTarget } from "./infer-target";
import {
  loadRowsById,
  loadRowsContext,
  type DatasetRowsContext,
} from "./rows-context";
import { patchTargetCell, TARGET_TABLE_FIELD } from "./target-cell";

type Scope = { request: Request; datasetId: string };

/** A work row's fields as the hierarchy helpers read them: "" for empty. */
export function currentValues(
  fields: Record<string, string | null>,
): Record<string, string> {
  const current: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    current[k] = v ?? "";
  }
  return current;
}

/**
 * A row's values after one cell changes: the parents a list value implies
 * are filled and the children it no longer allows are cleared. An assigned
 * row follows its table's tree, an unassigned one every table's.
 */
export function cellChangeValues(input: {
  trees: DatasetRowsContext["trees"];
  targetTableId: string | null;
  current: Record<string, string>;
  fieldKey: string;
  code: string;
}): Record<string, string> {
  const { trees, current, fieldKey, code } = input;
  if (input.targetTableId) {
    const tree = trees.find((t) => t.tableId === input.targetTableId);
    if (!tree) throw new ValidationError("Target table missing from standard");
    return applyChange({
      edges: tree.edges,
      fields: tree.fields,
      fieldKey,
      code,
      current,
    }).values;
  }
  return applyChangeUnion({ fieldKey, code, current, trees }).values;
}

function diffFieldPatch(
  fieldKeys: readonly string[],
  prev: Record<string, string | null>,
  nextValues: Record<string, string>,
): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  for (const key of fieldKeys) {
    const next = nextValues[key] ?? "";
    const before = prev[key] ?? "";
    if (next !== before) patch[key] = next === "" ? null : next;
  }
  return patch;
}

/**
 * What one cell edit writes: the field patch, and when the edit fills the top
 * of an unassigned row's hierarchy (A), the row's target table with it.
 */
function cellEditUpdate(input: {
  ctx: DatasetRowsContext;
  row: WorkRow;
  fieldKey: string;
  patch: Record<string, string | null>;
}): { update: Omit<WorkRowUpdate, "rowId">; isAssigned: boolean } {
  const { ctx, row, fieldKey, patch } = input;
  const assignment = isHierarchyField(ctx.trees, fieldKey)
    ? planInferredTarget(ctx, { ...row, fields: { ...row.fields, ...patch } })
    : null;
  if (!assignment) return { update: { patch }, isAssigned: false };
  return {
    update: {
      patch: { ...patch, ...assignment.update.patch },
      targetTableId: assignment.update.targetTableId,
      rowNotes: assignment.update.rowNotes,
    },
    isAssigned: true,
  };
}

/** A value an assigned row's table types differently is a 422. */
export function assertAssignedCellType(input: {
  ctx: Pick<DatasetRowsContext, "fieldMetas">;
  targetTableId: string | null;
  fieldKey: string;
  value: string | null;
}): void {
  if (!input.targetTableId) return;
  const meta = input.ctx.fieldMetas.find(
    (m) => m.tableId === input.targetTableId && m.fieldKey === input.fieldKey,
  );
  if (!meta || meta.isId) return;
  const raw = input.value ?? "";
  if (raw === "") return;
  if (!isValidValueForType(raw, meta.dataType, meta.typeParams)) {
    throw new ValidationError("Value does not match field type", [
      { path: input.fieldKey, message: `Invalid ${meta.dataType}` },
    ]);
  }
}

/**
 * The stage the row is written in. A sent row is the team lead's alone, an
 * approved one nobody's until the approval is undone.
 */
function writableStageOf(
  ctx: Pick<DatasetRowsContext, "stages">,
  row: WorkRow,
): WritableStage {
  const stage = rowStageOf(row);
  if (stage === "approved") throw new ConflictError("Row already approved");
  if (ctx.stages.includes(stage)) return stage;
  throw stage === "sent"
    ? new ConflictError("Row already sent")
    : new ForbiddenError("Missing required permission");
}

export async function patchCell(input: {
  scope: Scope;
  rowId: string;
  fieldKey: string;
  body: PatchCellBody;
}): Promise<PatchCellResponse> {
  const expectedRowVersion = requireIfMatch(input.scope.request);
  const ctx = await loadRowsContext(input.scope.request, {
    datasetId: input.scope.datasetId,
    access: "cells",
  });
  const fieldKey = input.fieldKey.toLowerCase();
  if (fieldKey === TARGET_TABLE_FIELD) {
    return patchTargetCell({
      ctx,
      rowId: input.rowId,
      value: input.body.value,
      expectedRowVersion,
    });
  }
  if (!ctx.fieldKeys.includes(fieldKey)) {
    throw new NotFoundError("Field not found on dataset");
  }
  const row = (await loadRowsById(ctx, [input.rowId])).get(input.rowId);
  if (!row) throw new NotFoundError("Row not found");
  const stage = writableStageOf(ctx, row);

  assertAssignedCellType({
    ctx,
    targetTableId: row.target_table_id,
    fieldKey,
    value: input.body.value,
  });

  const patch = diffFieldPatch(
    ctx.fieldKeys,
    row.fields,
    cellChangeValues({
      trees: ctx.trees,
      targetTableId: row.target_table_id,
      current: currentValues(row.fields),
      fieldKey,
      code: input.body.value ?? "",
    }),
  );
  const { update, isAssigned } = cellEditUpdate({ ctx, row, fieldKey, patch });
  const rowVersion = await writeCellUpdate({
    ...update,
    workTable: ctx.workTable,
    rowId: row.row_id,
    stage,
    expectedRowVersion,
  });
  if (isAssigned) {
    // As a manual assignment does: the new table's suggestions apply now.
    await rerunRulesForRows({
      datasetId: input.scope.datasetId,
      rowIds: [row.row_id],
    });
  }
  const checked = await refreshEntityStatus({ ...ctx, rowIds: [row.row_id] });
  return {
    row_id: row.row_id,
    field_key: fieldKey,
    value: update.patch?.[fieldKey] ?? input.body.value,
    row_version: rowVersion,
    validation_issues: checked.get(row.row_id)?.issues ?? null,
  };
}

export async function listFieldOptions(input: {
  scope: Scope;
  fieldKey: string;
  targetTableId: string | null;
  parents: Record<string, string>;
}) {
  const ctx = await loadRowsContext(input.scope.request, {
    datasetId: input.scope.datasetId,
    access: "view",
  });
  const fieldKey = input.fieldKey.toLowerCase();
  if (input.targetTableId) {
    const tree = ctx.trees.find((t) => t.tableId === input.targetTableId);
    if (!tree) throw new NotFoundError("Target table not found");
    const targetTableId = input.targetTableId;
    const codes = optionsUnderAncestors({
      tree,
      fieldKey,
      values: input.parents,
    });

    return {
      items: codes.map((code) => ({
        code,
        present_in_table_ids: [targetTableId],
      })),
    };
  }
  const items = optionsForUnion(fieldKey, input.parents, ctx.trees);
  return {
    items: items.map((item) => ({
      code: item.code,
      present_in_table_ids: item.presentInTableIds,
    })),
  };
}
