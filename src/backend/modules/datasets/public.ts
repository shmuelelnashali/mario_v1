import "server-only";

import { cache } from "react";

import { loadBasemapUrl, loadMartinUrl } from "@/core/config";
import {
  estimateStagingExtent,
  resolveStagingTable,
  type StagingExtent,
} from "@/core/physical";
import { assertCan } from "@/modules/identity/public";

import {
  getDataset,
  getDatasetGridColumns as loadDatasetGridColumns,
} from "./service";

export {
  createDataset,
  deleteDatasetAreas,
  deleteDatasetMapViews,
  deleteDatasetSelections,
  deleteDatasetRow,
  getDataset,
  getDatasetRowPermissions,
  getDatasetWorkTables,
  listDatasets,
  listPendingApprovals,
  requireDatasetAccess,
  setDatasetRawColumns,
  snapshotColumnNames,
  workFieldKeys,
} from "./service";
export { planTargetChange } from "./service/assign-target";
export { executeSelectionEdit, prepareSelectionEdit } from "./service";
export type { SelectionEditJob, SelectionEditResult } from "./service";
export { selectionCellsBodySchema } from "./schemas";
export {
  refreshEntityStatus,
  storeEntityStatuses,
} from "./service/entity-status";
export {
  loadTrees as loadDatasetTrees,
  type FieldTypeMeta,
} from "./service/rows-trees";
export type {
  DatasetDto,
  DatasetListItem,
  PendingApprovalDataset,
  PendingApprovalTable,
  DatasetGridColumnsDto,
  GridColumnDto,
  SelectionCellsBody,
} from "./schemas";

// ── the grids ─────────────────────────────────────────────────────────

export const getDatasetGridColumns = cache(loadDatasetGridColumns);

// ── the map ───────────────────────────────────────────────────────────

/**
 * Base URL the browser fetches map tiles from. Local: Martin directly; prod:
 * the proxy path in front of Martin (tile authz lands in this module later).
 */
export const getTileServerUrl = cache((): string => loadMartinUrl());

/** WMTS address of the map's background; null when this environment has none. */
export const getBasemapUrl = cache((): string | null => loadBasemapUrl());

export type DatasetMapLayer = {
  /**
   * Physical raw table, passed to Martin as `?table=`. This is the one place
   * a physical name reaches the client (core/physical keeps them server-side
   * otherwise): a decision for the map, taken knowingly. The tile function
   * only accepts `stg_raw_…` names of existing tables with a `geom` column.
   */
  tableName: string;
  /** Opening view; null when the table has no geometry. */
  extent: StagingExtent | null;
};

/** Null when the Dataset does not exist or has no imported raw table. */
export const getDatasetMapLayer = cache(
  async (datasetId: string): Promise<DatasetMapLayer | null> => {
    const dataset = await getDataset(datasetId);
    if (!dataset) {
      return null;
    }
    await assertCan({
      type: "particular",
      action: "view_datasets",
      catalogId: dataset.catalog_id,
    });
    const tableName = await resolveStagingTable(datasetId, "raw");
    if (!tableName) {
      return null;
    }
    return { tableName, extent: await estimateStagingExtent(tableName) };
  },
);
