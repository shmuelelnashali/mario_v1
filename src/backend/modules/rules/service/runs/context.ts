import "server-only";

import { NotFoundError } from "@/core/errors";
import {
  countStagingRows,
  listRawRowsByIds,
  listWorkRowsAfter,
  listWorkRowsByIds,
  type RawRow,
  type WorkRow,
} from "@/core/physical";
import { listActiveTables } from "@/modules/catalog/public";
import {
  getDataset,
  getDatasetWorkTables,
  loadDatasetTrees,
  refreshEntityStatus,
  workFieldKeys,
} from "@/modules/datasets/public";
import {
  ensureStandardLookupLoaded,
  findTableFieldById,
  loadStandardSnapshot,
  type TableFieldRef,
} from "@/modules/standards/public";

import * as repository from "../../repository";
import type { FieldRuleDto, RuleDto, TableRouteDto } from "../../schemas";
import { toFieldRuleDto, toRuleDto, toTableRouteDto } from "../shared";
import type { RunContext } from "./context-types";
import { snapshotFields } from "./snapshot-fields";

export type { FieldMeta, RunContext } from "./context-types";

/** Rows read (and written) per transaction of a run. */
const RUN_BATCH_ROWS = 1_000;

export type RunRowsInput = {
  datasetId: string;
  /** Limits the run to library rules / field rules with these ids. */
  ruleIds?: string[];
  rowIds?: string[];
  checkpoint?: (progress: number) => Promise<void>;
};

async function loadRulesAndRoutes(input: {
  catalogId: string;
  ruleIds?: string[];
}): Promise<{
  fills: FieldRuleDto[];
  routes: TableRouteDto[];
  rulesById: Map<string, RuleDto>;
}> {
  const routes = (await repository.listTableRoutes(input.catalogId))
    .filter((route) => route.is_active)
    .map(toTableRouteDto);
  let fills = (
    await repository.listFieldRulesForCatalog({
      catalogId: input.catalogId,
      action: "fill",
    })
  )
    .filter((link) => link.is_active)
    .map(toFieldRuleDto);
  if (input.ruleIds && input.ruleIds.length > 0) {
    const allow = new Set(input.ruleIds);
    fills = fills.filter(
      (link) => allow.has(link.id) || (link.rule_id && allow.has(link.rule_id)),
    );
  }
  const rulesById = new Map<string, RuleDto>();
  for (const link of fills) {
    if (!link.rule_id || rulesById.has(link.rule_id)) continue;
    const row = await repository.findRuleById(link.rule_id);
    if (row) rulesById.set(row.id, toRuleDto(row));
  }
  return { fills, routes, rulesById };
}

async function loadTableFields(
  fills: readonly FieldRuleDto[],
  fieldKeys: readonly string[],
): Promise<Map<string, TableFieldRef>> {
  const fields = new Map<string, TableFieldRef>();
  for (const id of new Set(fills.map((link) => link.table_field_id))) {
    const field = await findTableFieldById(id);
    if (field && fieldKeys.includes(field.physical_name)) fields.set(id, field);
  }
  return fields;
}

/** What every run over a Dataset needs, whatever rules it applies. */
type RunBase = Omit<
  RunContext,
  "tableFieldsById" | "fills" | "routes" | "rulesById"
>;

async function loadRunBase(input: RunRowsInput): Promise<RunBase> {
  const dataset = await getDataset(input.datasetId);
  if (!dataset) {
    throw new NotFoundError("Dataset not found");
  }
  const catalogId = dataset.catalog_id;
  await ensureStandardLookupLoaded(catalogId);

  const snapshot = await loadStandardSnapshot(catalogId);
  const fieldKeys = workFieldKeys(dataset, snapshot);
  const fields = snapshotFields(snapshot).filter((field) =>
    fieldKeys.includes(field.physical_name),
  );
  const { rawTable, enrichmentTable } = await getDatasetWorkTables(
    input.datasetId,
  );

  // On equal rank, order by catalog_tables.id (ULID = creation order).
  const tables = [...(await listActiveTables(catalogId))]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((t) => ({ id: t.id, name: t.key }));

  return {
    catalogId,
    datasetId: input.datasetId,
    snapshot,
    rawTable,
    workTable: enrichmentTable,
    rawColumns: dataset.raw_columns,
    fieldKeys,
    fields,
    tables,
    rowIds: input.rowIds,
    checkpoint: input.checkpoint,
  };
}

export async function loadRunContext(input: RunRowsInput): Promise<RunContext> {
  const base = await loadRunBase(input);
  const tableOrder = new Map(base.tables.map((t, idx) => [t.id, idx]));
  const { catalogId, fieldKeys } = base;

  const { fills, routes, rulesById } = await loadRulesAndRoutes({
    catalogId,
    ruleIds: input.ruleIds,
  });
  const tableFieldsById = await loadTableFields(fills, fieldKeys);
  const orderOf = (link: FieldRuleDto): number =>
    tableOrder.get(
      tableFieldsById.get(link.table_field_id)?.catalog_table_id ?? "",
    ) ?? Number.MAX_SAFE_INTEGER;
  const ordered = [...fills]
    .filter((link) => tableFieldsById.has(link.table_field_id))
    .sort(
      (a, b) =>
        a.rank - b.rank || orderOf(a) - orderOf(b) || a.id.localeCompare(b.id),
    );

  return {
    ...base,
    tableFieldsById,
    fills: ordered,
    routes,
    rulesById,
  };
}

export type BatchRow = { work: WorkRow; raw: RawRow | undefined };

/** The part of a run's context that reading rows in batches needs. */
type BatchSource = Pick<
  RunContext,
  | "snapshot"
  | "workTable"
  | "fieldKeys"
  | "rowIds"
  | "checkpoint"
  | "rawTable"
  | "rawColumns"
>;

async function withRawRows(
  ctx: BatchSource,
  rows: WorkRow[],
): Promise<BatchRow[]> {
  const rawRows = await listRawRowsByIds({
    rawTable: ctx.rawTable,
    columns: ctx.rawColumns,
    marioIds: [...new Set(rows.map((row) => row.mario_id))],
  });
  const rawById = new Map(rawRows.map((raw) => [raw.mario_id, raw]));
  return rows.map((work) => ({ work, raw: rawById.get(work.mario_id) }));
}

/**
 * Hand the run's rows to `handle` one batch at a time, so memory stays bounded
 * by the batch rather than by the Dataset. After each batch its rows are
 * validated again and get their `entity_status` recomputed, whatever the run
 * wrote to them.
 */
export async function forEachRowBatch(
  ctx: BatchSource,
  handle: (batch: BatchRow[]) => Promise<void>,
): Promise<void> {
  const { workTable, fieldKeys } = ctx;
  const { trees } = loadDatasetTrees(ctx.snapshot);
  const handleRows = async (rows: WorkRow[]): Promise<void> => {
    await handle(await withRawRows(ctx, rows));
    // Checked again; their status follows the checks.
    await refreshEntityStatus({
      snapshot: ctx.snapshot,
      workTable,
      fieldKeys,
      trees,
      raw: { rawTable: ctx.rawTable, columns: ctx.rawColumns },
      rowIds: rows.map((row) => row.row_id),
    });
  };
  if (ctx.rowIds) {
    const rows = await listWorkRowsByIds({
      workTable,
      fieldKeys,
      rowIds: ctx.rowIds,
    });
    await handleRows(rows);
    return;
  }
  const total = ctx.checkpoint ? await countStagingRows(workTable) : 0;
  let done = 0;
  let afterRowId: string | null = null;
  for (;;) {
    const rows: WorkRow[] = await listWorkRowsAfter({
      workTable,
      fieldKeys,
      afterRowId,
      limit: RUN_BATCH_ROWS,
    });
    if (rows.length > 0) {
      await handleRows(rows);
      done += rows.length;
      await ctx.checkpoint?.(total > 0 ? (done / total) * 100 : 0);
    }
    if (rows.length < RUN_BATCH_ROWS) return;
    afterRowId = rows.at(-1)?.row_id ?? null;
  }
}
