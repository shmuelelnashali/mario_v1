/**
 * Writes an edited cell through the API and reports failures as toasts.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import type { CellEditRequestEvent } from "ag-grid-community";
import { toast } from "sonner";

import {
  issueMessage,
  patchDatasetCell,
  StaleRowError,
} from "@/entities/dataset";
import type { DatasetRow, ValidationIssue } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { cellText, rowVersionOf, toPatchValue } from "../lib/cell-values";

const text = copy.processing.cellEdit;
const validationText = copy.processing.validation;

/**
 * The value is saved either way; when the row now fails a check, say so
 * (the grid also frames the cell once it reloads).
 */
function warnAboutIssues(issues: readonly ValidationIssue[] | null): void {
  if (!issues || issues.length === 0) return;
  toast.warning(validationText.savedWithIssues, {
    description: issues
      .map((issue) => issueMessage(issue, issue.field))
      .join("\n"),
  });
}

type CellEdit = Pick<
  CellEditRequestEvent<DatasetRow>,
  "data" | "colDef" | "oldValue" | "newValue"
>;

/**
 * Write a cell the user edited, then let the grids reload: the server may
 * have filled the cell's parents or cleared its children. A row changed by
 * someone else since it loaded is reloaded too, so the next try starts from
 * what is stored.
 */
export async function submitCellEdit(
  datasetId: string,
  edit: CellEdit,
  onSaved: () => void,
): Promise<void> {
  const fieldKey = edit.colDef.field;
  const rowVersion = rowVersionOf(edit.data);
  const value = toPatchValue(edit.newValue);
  if (
    !fieldKey ||
    rowVersion === null ||
    (value ?? "") === cellText(edit.oldValue).trim()
  ) {
    return;
  }
  try {
    const saved = await patchDatasetCell(datasetId, {
      rowId: edit.data.row_id,
      fieldKey,
      value,
      rowVersion,
    });
    warnAboutIssues(saved.issues);
    onSaved();
  } catch (error) {
    if (error instanceof StaleRowError) {
      toast.error(text.staleRow);
      onSaved();
      return;
    }
    toast.error(text.saveFailed);
  }
}
