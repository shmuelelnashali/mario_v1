/**
 * Column definitions for editable enrichment columns (editor, labels).
 * A list cell, and the target table, pick in AG Grid's own rich select, as
 * the POC did: the list drops open on the first click, by name, with the
 * cell's value marked, and narrows as the user types.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import type {
  ColDef,
  ICellEditorParams,
  IRichCellEditorParams,
} from "ag-grid-community";
import { toast } from "sonner";

import {
  canEditRow,
  fetchFieldOptions,
  isOutsideRowTable,
} from "@/entities/dataset";
import type {
  DatasetGridColumn,
  DatasetRow,
  RowPermissions,
} from "@/entities/dataset";
import { copy } from "@/shared/copy";

import {
  ancestorValues,
  cellText,
  isEditableColumn,
  targetTableOf,
} from "../lib/cell-values";

const text = copy.processing.cellEdit;

type PickerParams = IRichCellEditorParams<DatasetRow, string>;

/** The list item that empties the cell: blank, which the save turns to null. */
const CLEAR_VALUE = "";

/** The look and search every picker shares. */
const PICKER: PickerParams = {
  allowTyping: true,
  filterList: true,
  searchType: "matchAny",
  highlightMatch: true,
  cellHeight: 28,
};

/** "Clear" heads the list of a filled cell. */
function withClear(codes: readonly string[], current: string) {
  return current === "" ? [...codes] : [CLEAR_VALUE, ...codes];
}

/** A value by its name; the clear item by its own words. */
function pickerLabel(labels: Readonly<Record<string, string>>) {
  return (value: string | null | undefined): string => {
    if (value === CLEAR_VALUE) return text.clear;
    if (value === null || value === undefined) return "";
    return labels[value] ?? value;
  };
}

/** The params of one opened picker: its values, and the cell's marked. */
function pickerParams(
  current: string,
  labels: Readonly<Record<string, string>>,
  values: PickerParams["values"],
): PickerParams & { value: string | null } {
  return {
    ...PICKER,
    // The editor starts from this, so an empty cell shows nothing, not "clear".
    value: current === "" ? null : current,
    values,
    formatValue: pickerLabel(labels),
  };
}

/** The codes the row's parents allow (the server narrows them). */
async function loadOptions(
  {
    datasetId,
    columns,
  }: { datasetId: string; columns: readonly DatasetGridColumn[] },
  column: DatasetGridColumn,
  data: DatasetRow | undefined,
): Promise<string[]> {
  try {
    return await fetchFieldOptions(datasetId, {
      fieldKey: column.id,
      targetTableId: targetTableOf(data),
      parents: ancestorValues(columns, column, data),
    });
  } catch {
    toast.error(text.loadFailed);
    return [];
  }
}

/** Every id of a named column, in name order. */
function idsByName(labels: Readonly<Record<string, string>>): string[] {
  return Object.keys(labels).sort((a, b) =>
    (labels[a] ?? a).localeCompare(labels[b] ?? b, "he"),
  );
}

/**
 * Make the enrichment columns that have a standard field editable: a list
 * field picks from its (hierarchy-narrowed) options and shows Hebrew labels,
 * any other (by hand or mapped from a raw column) takes typed text, and the
 * target table column picks a table by its name. The grid only requests the edit
 * (`readOnlyEdit`); `submitCellEdit` writes it.
 */
export function withCellEditing(
  defs: ColDef<DatasetRow>[],
  context: {
    datasetId: string;
    columns: readonly DatasetGridColumn[];
    permissions: RowPermissions;
  },
): ColDef<DatasetRow>[] {
  type RowParams = { data: DatasetRow | undefined };
  type EditorParams = ICellEditorParams<DatasetRow>;
  const isRowOpen = ({ data }: RowParams) =>
    canEditRow(data, context.permissions);
  // Moving a row to another table clears fields: not once it was sent.
  const isTableOpen = ({ data }: RowParams) =>
    canEditRow(data, { ...context.permissions, canApprove: false });
  const byId = new Map(context.columns.map((column) => [column.id, column]));
  return defs.map((def) => {
    const column = def.field ? byId.get(def.field) : undefined;
    if (column?.value_labels) {
      // Stored ids shown by name (the target table): pick one by its name.
      const labels = column.value_labels;
      const ids = idsByName(labels);
      return {
        ...def,
        editable: isTableOpen,
        cellEditor: "agRichSelectCellEditor",
        cellEditorParams: ({ value }: EditorParams) => {
          const current = cellText(value);
          return pickerParams(current, labels, withClear(ids, current));
        },
      };
    }
    if (!column?.edit || !isEditableColumn(column)) {
      return def;
    }
    // A field the row's target table does not have is greyed, not edited.
    const isFieldOpen = (params: RowParams) =>
      isRowOpen(params) && !isOutsideRowTable(params.data, column);
    if (column.edit.fill_mode !== "options") {
      return { ...def, editable: isFieldOpen, cellEditor: "agTextCellEditor" };
    }
    const labels = column.edit.labels;
    return {
      ...def,
      editable: isFieldOpen,
      cellEditor: "agRichSelectCellEditor",
      cellEditorParams: ({ data, value }: EditorParams) => {
        const current = cellText(value);
        return pickerParams(current, labels, () =>
          loadOptions(context, column, data).then((codes) =>
            withClear(codes, current),
          ),
        );
      },
      valueFormatter: ({ value }) => {
        const code = cellText(value);
        return labels[code] ?? code;
      },
    };
  });
}
