"use client";

import type { ICellRendererParams } from "ag-grid-community";

import { MARIO_SELECTED_COLUMN } from "@/entities/dataset";
import type { DatasetRow } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { GridCheckbox } from "./grid-checkbox";
import type { SelectionGridContext } from "./select-header";

const text = copy.processing.selection;

/**
 * One row's box. Its state is the row's `mario_selected`, sent by the server
 * with the row — the only place that can answer it for a row a filter round
 * selected. A press shows the new state at once on the loaded rows, then
 * writes the one id in the background (see useDatasetSelection).
 */
export function SelectCell({
  data,
  context,
}: ICellRendererParams<DatasetRow, unknown, SelectionGridContext>) {
  const { selection } = context;
  if (!data) {
    // A loading placeholder: no row to select yet.
    return null;
  }
  const isChecked = data[MARIO_SELECTED_COLUMN] === true;
  const label = isChecked ? text.unselectRow : text.selectRow;
  return (
    <GridCheckbox
      label={label}
      checked={isChecked}
      onChange={() => {
        selection.getSnapshot().actions.toggleRow(data.row_id, !isChecked);
      }}
    />
  );
}
