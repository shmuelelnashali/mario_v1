/**
 * Writes one value into every selected row: starts the Run, lets the confirm
 * popup close, follows the Run on the page and reports the outcome as toasts.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { toast } from "sonner";

import { SelectionChangedError, startSelectionEdit } from "@/entities/dataset";
import type { RunTracker } from "@/entities/run";
import type { RunResponse } from "@/shared/api/generated";
import { copy } from "@/shared/copy";

import type { SelectionEdit } from "../lib/selection-edit";

const text = copy.processing.cellEdit.selection;

/** Tell how the finished Run ended; true when the grids should reload. */
function reportRun(run: RunResponse): boolean {
  const outcome = run.status === "completed" ? run.result?.outcome : undefined;
  if (outcome === "done") {
    const changed = Number(run.result?.changed ?? 0);
    toast.success(
      `${text.savedPrefix} ${changed.toLocaleString()} ${text.savedSuffix}`,
    );
    return true;
  }
  if (outcome === "stale") {
    toast.error(text.changed);
    return true;
  }
  toast.error(outcome === "too_many_groups" ? text.tooMany : text.saveFailed);
  return false;
}

/**
 * Write a confirmed selection edit. The popup closes once the Run starts
 * (`onStarted`); the page's progress bar follows it, then the grids reload.
 * A selection that changed size since the user confirmed writes nothing: the
 * counts are refreshed so the next try shows the real number.
 */
export async function submitSelectionEdit(input: {
  datasetId: string;
  edit: SelectionEdit;
  track: RunTracker["track"];
  onStarted: () => void;
  onSaved: () => void;
}): Promise<void> {
  const { edit } = input;
  let run: RunResponse;
  try {
    run = await startSelectionEdit(input.datasetId, {
      fieldKey: edit.fieldKey,
      value: edit.value,
      expectedSelected: edit.count,
    });
  } catch (error) {
    input.onStarted();
    if (error instanceof SelectionChangedError) {
      toast.error(text.changed);
      input.onSaved();
      return;
    }
    toast.error(text.saveFailed);
    return;
  }
  input.onStarted();
  try {
    const finished = await input.track(
      run.id,
      `${text.progressLabel} ${edit.columnName}`,
    );
    if (reportRun(finished)) input.onSaved();
  } catch {
    toast.error(text.saveFailed);
  }
}
