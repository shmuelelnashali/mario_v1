import type { SelectionSummary } from "@/entities/dataset";

/** The header box: empty, partial (dash) or full (tick). */
export type HeaderState = "none" | "some" | "all";

/**
 * Read against the FILTER ON SCREEN, never the whole Dataset: against the
 * whole table the box would read "some" forever under any filter, and the
 * press that should add a filter's rows could never become the one that
 * takes them back out.
 *
 * Unknown (still counting) reads as empty. That is the safe way round: an
 * empty box ADDS on press, which is never destructive; reading it as full
 * would arm the removal.
 */
export function headerStateOf(summary: SelectionSummary | null): HeaderState {
  if (!summary || summary.selectedMatching === 0) {
    return "none";
  }
  return summary.selectedMatching >= summary.matching ? "all" : "some";
}
