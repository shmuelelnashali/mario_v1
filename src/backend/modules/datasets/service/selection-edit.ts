import "server-only";

import type { StagingPair, WorkGroup, WorkGroupPatch } from "@/core/physical";
import type { SelectionRound } from "@/core/query";
import { ConflictError, NotFoundError } from "@/core/errors";
import { isHierarchyField, type TableTree } from "@/modules/standards/public";

import * as repo from "../repository";
import type { RowActionResult, SelectionCellsBody } from "../schemas";
import { refreshEntityStatus } from "./entity-status";
import { assignSelectionByHierarchy } from "./infer-target";
import { loadRowsContext, type DatasetRowsContext } from "./rows-context";
import {
  assertAssignedCellType,
  cellChangeValues,
  currentValues,
} from "./rows-patch";
import {
  assertAssignableTable,
  assertMayMove,
  editSelectionTarget,
  TARGET_TABLE_FIELD,
  targetOf,
} from "./target-cell";
import { getDatasetWorkTables } from "./work-tables";

/**
 * The fields a change of `fieldKey` reads or writes besides itself: its
 * ancestors (filled from the new value) and descendants (cleared when the
 * new value no longer allows them), in every table that has the field.
 */
export function hierarchyChainKeys(
  trees: readonly TableTree[],
  fieldKey: string,
): string[] {
  const keys = new Set<string>();
  for (const tree of trees) {
    if (!tree.fields.some((field) => field.fieldKey === fieldKey)) continue;
    const seen = new Set([fieldKey]);
    addAncestors(tree, fieldKey, seen);
    addDescendants(tree, fieldKey, seen);
    for (const key of seen) keys.add(key);
  }
  keys.delete(fieldKey);
  return [...keys];
}

/** The field's parent, grandparent… in the tree (a cycle stops the walk). */
function addAncestors(tree: TableTree, fieldKey: string, seen: Set<string>) {
  const parentOf = new Map(
    tree.fields.map((field) => [field.fieldKey, field.parentFieldKey]),
  );
  let parent = parentOf.get(fieldKey) ?? null;
  while (parent && parentOf.has(parent) && !seen.has(parent)) {
    seen.add(parent);
    parent = parentOf.get(parent) ?? null;
  }
}

/** The field's children, grandchildren… in the tree. */
function addDescendants(tree: TableTree, fieldKey: string, seen: Set<string>) {
  const queue = [fieldKey];
  for (let above = queue.shift(); above !== undefined; above = queue.shift()) {
    for (const field of tree.fields) {
      if (field.parentFieldKey === above && !seen.has(field.fieldKey)) {
        seen.add(field.fieldKey);
        queue.push(field.fieldKey);
      }
    }
  }
}

/**
 * Each group's patch: the edited field, plus the parents and children the
 * hierarchy moves with it — the same rules a single cell edit follows.
 */
export function planSelectionEdit(input: {
  ctx: Pick<DatasetRowsContext, "trees" | "fieldMetas">;
  fieldKey: string;
  value: string | null;
  matchKeys: readonly string[];
  groups: readonly WorkGroup[];
}): WorkGroupPatch[] {
  const { ctx, fieldKey, value, matchKeys } = input;
  for (const targetTableId of new Set(
    input.groups.map((g) => g.targetTableId),
  )) {
    assertAssignedCellType({ ctx, targetTableId, fieldKey, value });
  }
  return input.groups.map((group) => {
    const current = currentValues(group.fields);
    const next = cellChangeValues({
      trees: ctx.trees,
      targetTableId: group.targetTableId,
      current,
      fieldKey,
      code: value ?? "",
    });
    const patch: Record<string, string | null> = {
      [fieldKey]: next[fieldKey] || null,
    };
    for (const key of matchKeys) {
      const after = next[key] ?? "";
      if (after !== (current[key] ?? "")) patch[key] = after || null;
    }
    return { group, patch };
  });
}

/** A checked selection edit, ready to run. */
export type SelectionEditJob = {
  ctx: DatasetRowsContext;
  pair: StagingPair;
  rounds: readonly SelectionRound[];
  fieldKey: string;
  body: SelectionCellsBody;
};

/** How a selection edit ended; only `done` wrote rows. */
export type SelectionEditResult = RowActionResult & {
  outcome: "done" | "stale" | "too_many_groups";
};

function staleConflict(selected: number, expected: number): ConflictError {
  return new ConflictError(
    `The selection has ${selected} rows, not ${expected}; recount and retry`,
  );
}

/**
 * Check a selection edit before it runs: the field, the target table (on
 * `target_table_id`) and the selection's size (409 when it changed).
 */
export async function prepareSelectionEdit(
  request: Request,
  datasetId: string,
  body: SelectionCellsBody,
): Promise<SelectionEditJob> {
  const ctx = await loadRowsContext(request, { datasetId, access: "cells" });
  const fieldKey = body.field_key.toLowerCase();
  const isTarget = fieldKey === TARGET_TABLE_FIELD;
  if (!isTarget && !ctx.fieldKeys.includes(fieldKey)) {
    throw new NotFoundError("Field not found on dataset");
  }
  if (isTarget) {
    // Refused here, before the run starts, rather than failing inside it.
    assertMayMove(ctx);
    await assertAssignableTable(ctx, targetOf(body.value));
  }
  const [pair, { rounds }] = await Promise.all([
    getDatasetWorkTables(datasetId),
    repo.findSelection({ userId: ctx.userId, datasetId }),
  ]);
  const selected = await repo.countSelectedRows(pair, rounds);
  if (selected !== body.expected_selected) {
    throw staleConflict(selected, body.expected_selected);
  }
  return { ctx, pair, rounds, fieldKey, body };
}

/** Move the selection to a table; a selection that changed meanwhile is stale. */
async function runTargetEdit(
  job: SelectionEditJob,
  onProgress: (share: number) => Promise<void>,
): Promise<SelectionEditResult> {
  try {
    const result = await editSelectionTarget({ ...job, onProgress });
    return { ...result, outcome: "done" };
  } catch (error) {
    if (error instanceof ConflictError) {
      return { changed: 0, skipped: 0, outcome: "stale" };
    }
    throw error;
  }
}

/**
 * Write one value into a column of every selected row, reporting progress
 * (0–100): the edit itself, then the rows its hierarchy value assigns.
 */
export async function executeSelectionEdit(
  job: SelectionEditJob,
  checkpoint: (progress: number) => Promise<void> = async () => {},
): Promise<SelectionEditResult> {
  const { ctx, pair, rounds, fieldKey, body } = job;
  if (fieldKey === TARGET_TABLE_FIELD) {
    return runTargetEdit(job, (share) => checkpoint(share * 95));
  }
  const matchKeys = hierarchyChainKeys(ctx.trees, fieldKey).filter((key) =>
    ctx.fieldKeys.includes(key),
  );
  const outcome = await repo.editSelectedRows(pair, {
    rounds,
    expectedSelected: body.expected_selected,
    matchKeys,
    stages: ctx.stages,
    plan: (groups) =>
      planSelectionEdit({
        ctx,
        fieldKey,
        value: body.value,
        matchKeys,
        groups,
      }),
    onProgress: (share) => checkpoint(share * 90),
  });
  if (outcome.status !== "done") {
    return { changed: 0, skipped: 0, outcome: outcome.status };
  }
  if (ctx.stages.includes("draft") && isHierarchyField(ctx.trees, fieldKey)) {
    // A row whose top hierarchy value now names a table joins it.
    await assignSelectionByHierarchy({ ctx, pair, rounds });
  }
  // Checked again, and their status follows the checks.
  await refreshEntityStatus({ ...ctx, rowIds: outcome.changedRowIds });
  return {
    changed: outcome.changedRowIds.length,
    skipped: outcome.selected - outcome.changedRowIds.length,
    outcome: "done",
  };
}
