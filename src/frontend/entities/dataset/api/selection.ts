import { configureApiClient } from "@/shared/api/client";
import {
  datasetsAddSelectionRound,
  datasetsClearSelection,
  datasetsGetSelection,
  datasetsSummarizeSelection,
  datasetsToggleSelectionRow,
} from "@/shared/api/generated";

import type { ViewFilter } from "./query-rows";

/** `add` selects, `sub` unselects. */
type SelectionOp = "add" | "sub";

/** Counts the selection header is drawn from. */
export type SelectionSummary = {
  /** Every selected row of the Dataset. */
  selected: number;
  /** Selected rows that also match the filter on screen. */
  selectedMatching: number;
  /** Rows matching the filter on screen. */
  matching: number;
};

/** The selection's revision after a write: rows read before it are stale. */
type SelectionRevision = number;

function revisionOf(
  result: { data?: { rev: number }; error?: unknown },
  failure: string,
): SelectionRevision {
  if (result.error || !result.data) {
    throw new Error(failure);
  }
  return result.data.rev;
}

/** Select (or unselect) every row the filter matches — stored as the filter. */
export async function addSelectionRound(
  datasetId: string,
  op: SelectionOp,
  { filterModel, areaId }: ViewFilter,
): Promise<SelectionRevision> {
  configureApiClient();
  const result = await datasetsAddSelectionRound({
    path: { datasetId },
    body: { op, filter_model: filterModel, area_id: areaId },
  });
  return revisionOf(result, "Failed to update the selection");
}

/** One row's checkbox. */
export async function toggleSelectionRow(
  datasetId: string,
  op: SelectionOp,
  rowId: string,
): Promise<SelectionRevision> {
  configureApiClient();
  const result = await datasetsToggleSelectionRow({
    path: { datasetId },
    body: { op, row_id: rowId },
  });
  return revisionOf(result, "Failed to update the selection");
}

/** Unselect everything, from every round. */
export async function clearSelection(
  datasetId: string,
): Promise<SelectionRevision> {
  configureApiClient();
  const result = await datasetsClearSelection({ path: { datasetId } });
  return revisionOf(result, "Failed to clear the selection");
}

/** The selection as the map's tiles name it: key and revision. */
export type SelectionTiles = { key: string; rev: number };

/** Null when nothing is selected: the tiles then need no selection at all. */
export async function fetchSelectionTiles(
  datasetId: string,
): Promise<SelectionTiles | null> {
  configureApiClient();
  const result = await datasetsGetSelection({ path: { datasetId } });
  if (result.error || !result.data) {
    throw new Error("Failed to read the selection");
  }
  const { map_key: key, rev } = result.data;
  return key === null ? null : { key, rev };
}

export async function fetchSelectionSummary(
  datasetId: string,
  { filterModel, areaId }: ViewFilter,
): Promise<SelectionSummary> {
  configureApiClient();
  const result = await datasetsSummarizeSelection({
    path: { datasetId },
    body: { filter_model: filterModel, area_id: areaId },
  });
  if (result.error || !result.data) {
    throw new Error("Failed to count the selection");
  }
  return {
    selected: result.data.selected,
    selectedMatching: result.data.selected_matching,
    matching: result.data.matching,
  };
}
