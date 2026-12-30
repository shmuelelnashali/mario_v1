import "server-only";

export {
  deleteDatasetAreas,
  findAreaGeometry,
  hasArea,
  insertArea,
} from "./areas";
export {
  deleteDatasetById,
  findDatasetById,
  insertDataset,
  listDatasetNamesLike,
  listDatasetRows,
  updateDatasetRawColumns,
  type RawColumnSnapshot,
  type WorkColumnSnapshot,
} from "./datasets";
export { findFeature, identifyFeature } from "./features";
export {
  compileMapCondition,
  compileMapSelection,
  deleteDatasetMapViews,
  upsertMapView,
} from "./map-views";
export { countSelection, findRows, listPairColumns, locateRow } from "./rows";
export type { PairColumns, RowLookup, RowPosition, RowsWindow } from "./rows";
export {
  countSelectedRows,
  editSelectedRows,
  listSelectedReadyRows,
  listSelectedRowsOutside,
  listSelectedUnassignedRows,
} from "./selection-edit";
export type { SelectionEditOutcome } from "./selection-edit";
export {
  appendSelectionRound,
  clearSelection,
  deleteDatasetSelections,
  findSelection,
} from "./selections";
export type { MapSelection, SelectionKey } from "./selections";
