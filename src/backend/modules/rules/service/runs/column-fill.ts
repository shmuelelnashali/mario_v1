/**
 * Column fill from a raw column: checks, the Run, and the batched execution.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import { requireIdempotencyKey } from "@/core/http/idempotency";
import {
  countStagingRows,
  listRawRowsByIds,
  listWorkRowsAfter,
  setWorkColumnValues,
  type WorkRow,
} from "@/core/physical";
import {
  getDataset,
  getDatasetWorkTables,
  loadDatasetTrees,
  refreshEntityStatus,
  requireDatasetAccess,
  workFieldKeys,
} from "@/modules/datasets/public";
import { createOrReuseRun, type RunDto } from "@/modules/runs/public";
import {
  listTableFieldsByColumn,
  loadStandardSnapshot,
} from "@/modules/standards/public";

import * as repo from "../../repository";
import type { ColumnFillBody } from "../../schemas";
import { planFillRow, type ColumnFillPlan } from "./column-fill-plan";

/** Rows read and written per round trip. */
const FILL_BATCH_ROWS = 5_000;

/** Checked before the run starts, so a wrong column is a 422, not a failed run. */
async function preparePlan(
  dataset: Awaited<ReturnType<typeof requireDatasetAccess>>["dataset"],
  body: ColumnFillBody,
): Promise<ColumnFillPlan> {
  const source = dataset.raw_columns.find(
    (column) => column.physical_name === body.raw_column,
  );
  if (!source) {
    throw new ValidationError("Unknown raw column", [
      { path: "raw_column", message: "Not a column of this Dataset" },
    ]);
  }
  const snapshot = await loadStandardSnapshot(dataset.catalog_id);
  const fieldKeys = workFieldKeys(dataset, snapshot);
  if (!fieldKeys.includes(body.field_key)) {
    throw new ValidationError("Unknown enrichment field", [
      { path: "field_key", message: "Not a fillable field of this Dataset" },
    ]);
  }
  const targetTableId = body.target_table_id ?? null;
  // Only fields the catalog maps from a raw column are filled this way.
  const mapped = (
    await listTableFieldsByColumn(dataset.catalog_id, body.field_key)
  ).filter(
    (field) =>
      !field.is_id &&
      field.fill_mode === "raw_column" &&
      (targetTableId === null || field.catalog_table_id === targetTableId),
  );
  if (mapped.length === 0) {
    throw new ValidationError("Field is not filled from a raw column", [
      targetTableId === null
        ? { path: "field_key", message: "Fill mode is not raw_column" }
        : {
            path: "target_table_id",
            message: "The table does not fill this field from a raw column",
          },
    ]);
  }
  return {
    fieldKey: body.field_key,
    source,
    writeMode: body.write_mode,
    fieldsByTable: new Map(
      mapped.map((field) => [field.catalog_table_id, field]),
    ),
    shouldFillUnassigned: targetTableId === null,
  };
}

/** Start filling an enrichment column from a raw column (a tracked run). */
export async function startColumnFillRun(
  request: Request,
  input: { datasetId: string; body: ColumnFillBody },
): Promise<{ dto: RunDto; created: boolean }> {
  const { user, dataset } = await requireDatasetAccess(
    request,
    input.datasetId,
    "update_table",
  );
  const plan = await preparePlan(dataset, input.body);
  return createOrReuseRun({
    userId: user.id,
    operationType: "column_fill",
    datasetId: input.datasetId,
    idempotencyKey: requireIdempotencyKey(request),
    requestBody: input.body,
    execute: ({ checkpoint }) =>
      executeColumnFill({
        datasetId: input.datasetId,
        plan,
        checkpoint,
      }),
  });
}

/** The batch's writes: each row's raw value, planned in memory. */
async function planBatch(input: {
  plan: ColumnFillPlan;
  rawTable: string;
  rows: WorkRow[];
}) {
  const raw = await listRawRowsByIds({
    rawTable: input.rawTable,
    columns: [input.plan.source],
    marioIds: [...new Set(input.rows.map((row) => row.mario_id))],
    withGeometry: false,
  });
  const rawById = new Map(raw.map((row) => [row.mario_id, row.fields]));
  const sourceName = input.plan.source.source_name;
  return input.rows.flatMap((work) => {
    const rawValue = rawById.get(work.mario_id)?.[sourceName] ?? null;
    return planFillRow({ plan: input.plan, work, rawValue }) ?? [];
  });
}

/** What a row's `entity_status` is computed from, loaded once per run. */
async function loadStatusContext(datasetId: string, rawTable: string) {
  const dataset = await getDataset(datasetId);
  if (!dataset) throw new NotFoundError("Dataset not found");
  const snapshot = await loadStandardSnapshot(dataset.catalog_id);
  return {
    snapshot,
    fieldKeys: workFieldKeys(dataset, snapshot),
    trees: loadDatasetTrees(snapshot).trees,
    raw: { rawTable, columns: dataset.raw_columns },
  };
}

/**
 * Write a planned fill into every row of the Dataset: per batch, one read of
 * the work rows, one of the raw column, and one bulk update.
 */
export async function executeColumnFill(input: {
  datasetId: string;
  plan: ColumnFillPlan;
  checkpoint?: (progress: number) => Promise<void>;
}): Promise<Record<string, unknown>> {
  const { plan } = input;
  const { rawTable, enrichmentTable: workTable } = await getDatasetWorkTables(
    input.datasetId,
  );
  // Recorded first: a row assigned while the fill runs gets it as well.
  await repo.upsertColumnMappings({
    datasetId: input.datasetId,
    catalogTableIds: [...plan.fieldsByTable.keys()],
    fieldKey: plan.fieldKey,
    rawColumn: plan.source.physical_name,
    writeMode: plan.writeMode,
  });
  const statusContext = await loadStatusContext(input.datasetId, rawTable);
  const total = await countStagingRows(workTable);
  let done = 0;
  let written = 0;
  let afterRowId: string | null = null;
  for (;;) {
    const rows: WorkRow[] = await listWorkRowsAfter({
      workTable,
      fieldKeys: [plan.fieldKey],
      afterRowId,
      limit: FILL_BATCH_ROWS,
    });
    if (rows.length > 0) {
      const values = await planBatch({ plan, rawTable, rows });
      const applied = await setWorkColumnValues({
        workTable,
        column: plan.fieldKey,
        values,
      });
      // Checked again; their status follows the checks.
      await refreshEntityStatus({
        ...statusContext,
        workTable,
        rowIds: [...applied],
      });
      written += applied.size;
      done += rows.length;
      await input.checkpoint?.(total > 0 ? (done / total) * 100 : 100);
    }
    if (rows.length < FILL_BATCH_ROWS) break;
    afterRowId = rows.at(-1)?.row_id ?? null;
  }
  return { written, skipped: done - written, kind: "column_fill" };
}
