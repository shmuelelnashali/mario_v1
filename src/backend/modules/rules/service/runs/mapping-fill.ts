/**
 * Column mappings on assignment: a row that joins a target table gets the raw
 * values the Dataset's column fills recorded for that table.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import "server-only";

import {
  listRawRowsByIds,
  listWorkRowsByIds,
  updateWorkRows,
  type RawColumnRef,
  type WorkRow,
  type WorkRowUpdate,
} from "@/core/physical";
import { getDataset, getDatasetWorkTables } from "@/modules/datasets/public";
import {
  listTableFieldsByColumn,
  type TableFieldRef,
} from "@/modules/standards/public";

import * as repo from "../../repository";
import { planFillRow, type ColumnFillPlan } from "./column-fill-plan";

/** Rows read and written per round trip. */
const MAPPING_BATCH_ROWS = 1_000;

/** One table's recorded fills, ready to plan rows with. */
type TablePlans = Map<string, ColumnFillPlan[]>;

/**
 * One row's update from its table's mappings, or null when none changes it.
 * Each mapping is planned as a fill of that one row would be (write mode,
 * type conversion, notes), on the row as the previous mapping left it.
 */
export function planMappedRow(input: {
  plans: readonly ColumnFillPlan[];
  work: WorkRow;
  rawFields: Record<string, string | null>;
}): WorkRowUpdate | null {
  let current = input.work;
  const patch: Record<string, string | null> = {};
  for (const plan of input.plans) {
    const rawValue = input.rawFields[plan.source.source_name] ?? null;
    const write = planFillRow({ plan, work: current, rawValue });
    if (!write) continue;
    patch[plan.fieldKey] = write.value;
    current = {
      ...current,
      fields: { ...current.fields, [plan.fieldKey]: write.value },
      row_notes: write.rowNotes ?? current.row_notes,
    };
  }
  if (Object.keys(patch).length === 0) return null;
  return {
    rowId: input.work.row_id,
    patch,
    ...(current.row_notes === input.work.row_notes
      ? {}
      : { rowNotes: current.row_notes }),
    expectedRowVersion: input.work.row_version,
  };
}

/**
 * The Dataset's mappings as fill plans, by table. A mapping whose raw column
 * is gone, or whose table no longer fills the column from a raw column, is
 * left out.
 */
async function loadTablePlans(input: {
  catalogId: string;
  rawColumns: readonly RawColumnRef[];
  mappings: readonly repo.ColumnMappingRow[];
}): Promise<TablePlans> {
  const fieldKeys = [...new Set(input.mappings.map((m) => m.fieldKey))];
  const refs = new Map<string, TableFieldRef>();
  for (const fieldKey of fieldKeys) {
    for (const field of await listTableFieldsByColumn(
      input.catalogId,
      fieldKey,
    )) {
      if (!field.is_id && field.fill_mode === "raw_column") {
        refs.set(`${field.catalog_table_id}\u0000${fieldKey}`, field);
      }
    }
  }
  const plans: TablePlans = new Map();
  for (const mapping of input.mappings) {
    const field = refs.get(
      `${mapping.catalogTableId}\u0000${mapping.fieldKey}`,
    );
    const source = input.rawColumns.find(
      (column) => column.physical_name === mapping.rawColumn,
    );
    if (!field || !source) continue;
    const tablePlans = plans.get(mapping.catalogTableId) ?? [];
    tablePlans.push({
      fieldKey: mapping.fieldKey,
      source,
      writeMode: mapping.writeMode,
      fieldsByTable: new Map([[mapping.catalogTableId, field]]),
      shouldFillUnassigned: false,
    });
    plans.set(mapping.catalogTableId, tablePlans);
  }
  return plans;
}

async function applyBatch(input: {
  plans: TablePlans;
  tables: { rawTable: string; enrichmentTable: string };
  rowIds: readonly string[];
}): Promise<number> {
  const { plans, tables } = input;
  const allPlans = [...plans.values()].flat();
  const rows = await listWorkRowsByIds({
    workTable: tables.enrichmentTable,
    fieldKeys: [...new Set(allPlans.map((plan) => plan.fieldKey))],
    rowIds: input.rowIds,
  });
  const covered = rows.filter(
    (row) => row.target_table_id && plans.has(row.target_table_id),
  );
  if (covered.length === 0) return 0;
  const raw = await listRawRowsByIds({
    rawTable: tables.rawTable,
    columns: [
      ...new Map(
        allPlans.map((p) => [p.source.source_name, p.source]),
      ).values(),
    ],
    marioIds: [...new Set(covered.map((row) => row.mario_id))],
    withGeometry: false,
  });
  const rawById = new Map(raw.map((row) => [row.mario_id, row.fields]));
  const updates = covered.flatMap((work) => {
    const update = planMappedRow({
      plans: plans.get(work.target_table_id ?? "") ?? [],
      work,
      rawFields: rawById.get(work.mario_id) ?? {},
    });
    return update ?? [];
  });
  const applied = await updateWorkRows({
    workTable: tables.enrichmentTable,
    updates,
  });
  return applied.size;
}

/**
 * Give rows that just joined a target table what the Dataset's column fills
 * recorded for it. Rows still unassigned, or in a table with no mapping, are
 * left. Returns how many rows changed.
 */
export async function applyColumnMappingsToRows(input: {
  datasetId: string;
  rowIds: readonly string[];
}): Promise<number> {
  if (input.rowIds.length === 0) return 0;
  const mappings = await repo.listColumnMappings(input.datasetId);
  if (mappings.length === 0) return 0;
  const dataset = await getDataset(input.datasetId);
  if (!dataset) return 0;
  const plans = await loadTablePlans({
    catalogId: dataset.catalog_id,
    rawColumns: dataset.raw_columns,
    mappings,
  });
  if (plans.size === 0) return 0;
  const tables = await getDatasetWorkTables(input.datasetId);
  let changed = 0;
  for (let at = 0; at < input.rowIds.length; at += MAPPING_BATCH_ROWS) {
    changed += await applyBatch({
      plans,
      tables,
      rowIds: input.rowIds.slice(at, at + MAPPING_BATCH_ROWS),
    });
  }
  return changed;
}
