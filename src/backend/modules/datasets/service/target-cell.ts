import "server-only";

import { updateWorkRows, type StagingPair } from "@/core/physical";
import type { SelectionRound } from "@/core/query";
import { ConflictError, ForbiddenError, NotFoundError } from "@/core/errors";
import { getCatalogTable } from "@/modules/catalog/public";
import { rerunRulesForRows } from "@/modules/rules/public";
import { canAssignTable } from "@/modules/standards/public";

import * as repo from "../repository";
import type {
  PatchCellResponse,
  RowActionResult,
  SelectionCellsBody,
} from "../schemas";
import { planTargetChange } from "./assign-target";
import { refreshEntityStatus } from "./entity-status";
import { loadRowsById, type DatasetRowsContext } from "./rows-context";
import { writeCellUpdate } from "./cell-write";

/**
 * The enrichment grid's target table column. Its cell edits move the row to
 * another table (or to none), the same move a manual assignment makes.
 */
export const TARGET_TABLE_FIELD = "target_table_id";

/** Rows read and written per round trip when a selection is moved. */
const MOVE_BATCH = 500;

type TargetContext = DatasetRowsContext;

/** A cell value names the table; an empty one leaves the row unassigned. */
export function targetOf(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** A table of another catalog is a 404; one the Dataset predates is a 409. */
export async function assertAssignableTable(
  ctx: Pick<TargetContext, "catalogId" | "identityByTable" | "fieldKeys">,
  targetTableId: string | null,
): Promise<void> {
  if (!targetTableId) return;
  const table = await getCatalogTable(ctx.catalogId, targetTableId);
  if (!table) throw new NotFoundError("Target table not found");
  if (!canAssignTable(ctx.identityByTable, table.id, ctx.fieldKeys)) {
    throw new ConflictError(
      "The target table was added after the Dataset was created",
    );
  }
}

/**
 * Moving a row clears fields, so it is done to drafts only: a team lead who
 * wants another table returns the row.
 */
export function assertMayMove(ctx: Pick<TargetContext, "stages">): void {
  if (!ctx.stages.includes("draft")) {
    throw new ForbiddenError("Missing required permission");
  }
}

function planMove(
  ctx: TargetContext,
  row: Parameters<typeof planTargetChange>[0]["row"],
  targetTableId: string | null,
) {
  return planTargetChange({
    row,
    targetTableId,
    trees: ctx.trees,
    identityByTable: ctx.identityByTable,
    fieldMetas: ctx.fieldMetas,
    fieldKeys: ctx.fieldKeys,
  });
}

/** A row that joined a table gets that table's suggestions. */
async function rerunForTable(
  ctx: TargetContext,
  targetTableId: string | null,
  rowIds: string[],
): Promise<void> {
  if (targetTableId && rowIds.length > 0) {
    await rerunRulesForRows({ datasetId: ctx.dataset.id, rowIds });
  }
}

/** One row's target table cell, written like any cell (If-Match). */
export async function patchTargetCell(input: {
  ctx: TargetContext;
  rowId: string;
  value: string | null;
  /** The row_version the client edited (If-Match). */
  expectedRowVersion: number;
}): Promise<PatchCellResponse> {
  const { ctx } = input;
  assertMayMove(ctx);
  const targetTableId = targetOf(input.value);
  await assertAssignableTable(ctx, targetTableId);
  const row = (await loadRowsById(ctx, [input.rowId])).get(input.rowId);
  if (!row) throw new NotFoundError("Row not found");
  if (row.sent_at) throw new ConflictError("Row already sent");
  let rowVersion = row.row_version;
  if (row.target_table_id !== targetTableId) {
    const { update } = planMove(ctx, row, targetTableId);
    rowVersion = await writeCellUpdate({
      ...update,
      workTable: ctx.workTable,
      expectedRowVersion: input.expectedRowVersion,
    });
    await rerunForTable(ctx, targetTableId, [row.row_id]);
  }
  // Another table, other rules: the row is checked against its new table's.
  const checked = await refreshEntityStatus({ ...ctx, rowIds: [row.row_id] });
  return {
    row_id: row.row_id,
    field_key: TARGET_TABLE_FIELD,
    value: targetTableId,
    row_version: rowVersion,
    validation_issues: checked.get(row.row_id)?.issues ?? null,
  };
}

/** Move every selected row (not yet sent) to one target table, or to none. */
export async function editSelectionTarget(input: {
  ctx: TargetContext;
  pair: StagingPair;
  rounds: readonly SelectionRound[];
  body: SelectionCellsBody;
  /** The share of the selection moved so far (0–1). */
  onProgress?: (share: number) => Promise<void>;
}): Promise<RowActionResult> {
  const { ctx, pair, rounds, body } = input;
  assertMayMove(ctx);
  const targetTableId = targetOf(body.value);
  await assertAssignableTable(ctx, targetTableId);
  const selected = await repo.countSelectedRows(pair, rounds);
  if (selected !== body.expected_selected) {
    throw new ConflictError(
      `The selection has ${selected} rows, not ${body.expected_selected}; recount and retry`,
    );
  }
  const moved: string[] = [];
  let seen = 0;
  let afterRowId: string | null = null;
  for (;;) {
    const rows = await repo.listSelectedRowsOutside(pair, {
      rounds,
      fieldKeys: ctx.fieldKeys,
      targetTableId,
      afterRowId,
      limit: MOVE_BATCH,
    });
    const updates = rows.map((row) => planMove(ctx, row, targetTableId).update);
    const applied = [
      ...(await updateWorkRows({ workTable: ctx.workTable, updates })),
    ];
    // Checked against the new table's rules; the status follows the checks.
    await refreshEntityStatus({ ...ctx, rowIds: applied });
    moved.push(...applied);
    seen += rows.length;
    await input.onProgress?.(selected > 0 ? seen / selected : 1);
    const last = rows.at(-1);
    if (!last || rows.length < MOVE_BATCH) break;
    afterRowId = last.row_id;
  }
  // The suggestions it runs check their rows again as they write them.
  await rerunForTable(ctx, targetTableId, moved);
  return { changed: moved.length, skipped: selected - moved.length };
}
