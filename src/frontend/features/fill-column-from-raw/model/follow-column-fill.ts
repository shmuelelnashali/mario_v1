/**
 * Follow a started column fill on the page, then tell its counts as a toast.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { toast } from "sonner";

import type { RunTracker } from "@/entities/run";
import { copy } from "@/shared/copy";

import { columnFillOutcome } from "../api/column-fill";

const text = copy.processing.fillColumn;

export async function followColumnFill(input: {
  runId: string;
  fieldKey: string;
  track: RunTracker["track"];
  /** The run ended, whichever way: the grids reload. */
  onEnded: () => void;
}): Promise<void> {
  try {
    const run = await input.track(
      input.runId,
      `${text.progressLabel} ${input.fieldKey}`,
    );
    const { written, skipped } = columnFillOutcome(run);
    toast.success(`${text.done}: ${input.fieldKey}`, {
      description: `${text.written}: ${written.toLocaleString("he-IL")} · ${text.skipped}: ${skipped.toLocaleString("he-IL")}`,
    });
  } catch {
    toast.error(`${text.failed}: ${input.fieldKey}`);
  } finally {
    input.onEnded();
  }
}
