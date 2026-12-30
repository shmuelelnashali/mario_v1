import type { AdvancedFilterModel, FilterModel } from "ag-grid-community";

import type { RowsFilterModel } from "@/entities/dataset";

function toColumnFilterModel(
  model: FilterModel | AdvancedFilterModel | null,
): FilterModel {
  // Advanced Filter (not enabled here) is a single node tagged with filterType.
  if (model === null || typeof model.filterType === "string") {
    return {};
  }
  return model;
}

/**
 * One filter model for the working view: the peer grid's filters plus the
 * requesting grid's own. Own wins on shared columns (it is the fresher one).
 */
export function combineFilterModels(
  peerModel: FilterModel,
  ownModel: FilterModel | AdvancedFilterModel | null,
): RowsFilterModel {
  return { ...peerModel, ...toColumnFilterModel(ownModel) };
}

/** True when a column present in both grids is filtered differently. */
export function hasSharedFilterDiverged(
  ownModel: FilterModel,
  peerModel: FilterModel,
  columnId: string,
): boolean {
  return (
    JSON.stringify(ownModel[columnId] ?? null) !==
    JSON.stringify(peerModel[columnId] ?? null)
  );
}
