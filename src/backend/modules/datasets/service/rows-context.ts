import "server-only";

import {
  listWorkRowsByIds,
  type WorkRow,
  type WritableStage,
} from "@/core/physical";
import {
  loadStandardSnapshot,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";

import type { DatasetDto } from "../schemas";
import { requireCellAccess, requireDatasetAccess } from "./access";
import { loadTrees, type FieldTypeMeta } from "./rows-trees";
import { getDatasetWorkTables, workFieldKeys } from "./work-tables";

export type DatasetRowsContext = {
  /** Who is asking: the selection an edit reads is theirs. */
  userId: string;
  /** The rows the caller may write, by where they stand in the approval. */
  stages: readonly WritableStage[];
  catalogId: string;
  dataset: DatasetDto;
  workTable: string;
  /** The Dataset's raw table and columns, for conditions on raw columns. */
  raw: { rawTable: string; columns: DatasetDto["raw_columns"] };
  fieldKeys: string[];
  trees: TableTree[];
  identityByTable: Map<string, string>;
  fieldMetas: FieldTypeMeta[];
  /** The catalog's standard, as loaded for this request (validation reads it). */
  snapshot: StandardSnapshot;
};

/**
 * What the caller is about to do: read, write drafts, write cells of any
 * stage they may, or decide on sent rows.
 */
type RowsAccess = "view" | "draft" | "cells" | "approve";

async function authorizeRows(
  request: Request,
  { datasetId, access }: { datasetId: string; access: RowsAccess },
) {
  switch (access) {
    case "cells":
      return requireCellAccess(request, datasetId);
    case "view":
      return {
        ...(await requireDatasetAccess(request, datasetId, "view_datasets")),
        stages: [],
      };
    case "draft":
      return {
        ...(await requireDatasetAccess(request, datasetId, "update_table")),
        stages: ["draft" as const],
      };
    case "approve":
      return {
        ...(await requireDatasetAccess(request, datasetId, "publish")),
        stages: ["sent" as const],
      };
  }
}

export async function loadRowsContext(
  request: Request,
  input: { datasetId: string; access: RowsAccess },
): Promise<DatasetRowsContext> {
  const { user, dataset, stages } = await authorizeRows(request, input);
  const { rawTable, enrichmentTable } = await getDatasetWorkTables(dataset.id);
  const snapshot = await loadStandardSnapshot(dataset.catalog_id);
  const fieldKeys = workFieldKeys(dataset, snapshot);
  const { trees, identityByTable, fieldMetas } = loadTrees(snapshot);

  return {
    userId: user.id,
    stages,
    catalogId: dataset.catalog_id,
    dataset,
    workTable: enrichmentTable,
    raw: { rawTable, columns: dataset.raw_columns },
    fieldKeys,
    trees,
    identityByTable,
    fieldMetas,
    snapshot,
  };
}

/** Only the rows a request names — never the whole work table. */
export async function loadRowsById(
  ctx: DatasetRowsContext,
  rowIds: readonly string[],
): Promise<Map<string, WorkRow>> {
  const rows = await listWorkRowsByIds({
    workTable: ctx.workTable,
    fieldKeys: ctx.fieldKeys,
    rowIds,
  });
  return new Map(rows.map((row) => [row.row_id, row]));
}
