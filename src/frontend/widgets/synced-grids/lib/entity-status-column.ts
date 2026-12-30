import type { ColDef } from "ag-grid-community";

import { APPROVAL_NOTE_COLUMN, ENTITY_STATUS_COLUMN } from "@/entities/dataset";
import type { DatasetRow } from "@/entities/dataset";

/** Never shown, nor offered in the column chooser. */
const hidden = {
  hide: true,
  lockVisible: true,
  suppressColumnsToolPanel: true,
} satisfies ColDef<DatasetRow>;

/**
 * The entity status and the team lead's note are never shown: the actions
 * column says both. The status stays in the grid for its filter, which the
 * "sent only" button sets.
 */
export function withEntityStatusColumn(
  defs: readonly ColDef<DatasetRow>[],
): ColDef<DatasetRow>[] {
  const isStatus = (def: ColDef<DatasetRow>) =>
    def.field === ENTITY_STATUS_COLUMN;
  const isNote = (def: ColDef<DatasetRow>) =>
    def.field === APPROVAL_NOTE_COLUMN;
  return [
    ...defs.filter(isStatus).map((def) => ({
      ...def,
      ...hidden,
      filter: "agTextColumnFilter",
    })),
    ...defs.filter(isNote).map((def) => ({ ...def, ...hidden })),
    ...defs.filter((def) => !isStatus(def) && !isNote(def)),
  ];
}
