/**
 * Enrichment cell API: write one cell (If-Match), start writing one value
 * into every selected row (a Run), list a field's allowed codes.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { configureApiClient } from "@/shared/api/client";
import {
  datasetsEditSelectionCells,
  datasetsOptions,
  datasetsRowsPatchCell,
} from "@/shared/api/generated";
import type {
  DatasetsOptionsData,
  RunResponse,
  ValidationIssue,
} from "@/shared/api/generated";

/** The row changed since it was loaded: reload it before editing again. */
export class StaleRowError extends Error {
  constructor() {
    super("The row was changed by someone else");
    this.name = "StaleRowError";
  }
}

export type CellPatch = {
  rowId: string;
  /** The enrichment column (`DatasetGridColumn.id`). */
  fieldKey: string;
  /** Null clears the cell. */
  value: string | null;
  /** The row_version the edit was made on. */
  rowVersion: number;
};

/**
 * Write one enrichment cell. The server applies the hierarchy: it fills the
 * parents a list value implies and clears children it no longer allows.
 */
export async function patchDatasetCell(
  datasetId: string,
  { rowId, fieldKey, value, rowVersion }: CellPatch,
): Promise<{ rowVersion: number; issues: ValidationIssue[] | null }> {
  configureApiClient();
  const result = await datasetsRowsPatchCell({
    path: { datasetId, rowId, fieldKey },
    headers: { "If-Match": `"${rowVersion}"` },
    body: { value },
  });
  if (result.response.status === 412) {
    throw new StaleRowError();
  }
  if (result.error || !result.data) {
    throw new Error("Failed to update the cell");
  }
  return {
    rowVersion: result.data.row_version,
    // The row's failed checks after the edit (null: the row is unassigned).
    issues: result.data.validation_issues ?? null,
  };
}

/** The selection is no longer the size the user confirmed: nothing was written. */
export class SelectionChangedError extends Error {
  constructor() {
    super("The selection changed since it was counted");
    this.name = "SelectionChangedError";
  }
}

export type SelectionCellsEdit = {
  /** The enrichment column (`DatasetGridColumn.id`). */
  fieldKey: string;
  /** Null clears the cells. */
  value: string | null;
  /** How many selected rows the user confirmed the edit for. */
  expectedSelected: number;
};

/**
 * Start writing one value into a column of every selected row, by the same
 * rules as a single cell (the hierarchy fills parents and clears children).
 * Rows already sent are skipped. Returns the Run that does it.
 */
export async function startSelectionEdit(
  datasetId: string,
  { fieldKey, value, expectedSelected }: SelectionCellsEdit,
): Promise<RunResponse> {
  configureApiClient();
  const result = await datasetsEditSelectionCells({
    path: { datasetId },
    // One key per confirm: a retried request is the same edit, not a second one.
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      field_key: fieldKey,
      value,
      expected_selected: expectedSelected,
    },
  });
  if (result.response.status === 409) {
    throw new SelectionChangedError();
  }
  if (result.error || !result.data) {
    throw new Error("Failed to start updating the selected rows");
  }
  return result.data;
}

export type FieldOptionsLookup = {
  fieldKey: string;
  /** The row's table; null lists the codes of every table. */
  targetTableId: string | null;
  /** Values of the row's ancestor fields, by column; empty ones are left out. */
  parents: Record<string, string>;
};

/** The list codes a cell may take, narrowed by its ancestors' values. */
export async function fetchFieldOptions(
  datasetId: string,
  { fieldKey, targetTableId, parents }: FieldOptionsLookup,
): Promise<string[]> {
  configureApiClient();
  // `parent.<field>` params are open-ended, so they are not in the typed query.
  const query: DatasetsOptionsData["query"] = {
    field_key: fieldKey,
    ...(targetTableId ? { target_table_id: targetTableId } : {}),
    ...Object.fromEntries(
      Object.entries(parents)
        .filter(([, value]) => value !== "")
        .map(([key, value]) => [`parent.${key}`, value]),
    ),
  };
  const result = await datasetsOptions({ path: { datasetId }, query });
  if (result.error || !result.data) {
    throw new Error("Failed to load the field's options");
  }
  return result.data.items.map((item) => item.code);
}
