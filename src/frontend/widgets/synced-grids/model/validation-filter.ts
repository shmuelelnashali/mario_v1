/**
 * The validation quick filter as a filter on the status column: "equals
 * error" / "warning" / "ok", or no filter for all rows.
 * Docs (Hebrew): docs/validation.md
 */
import { isValidationStatus } from "@/entities/dataset";
import type { RowsFilterModel, ValidationStatus } from "@/entities/dataset";

/** The status the column's filter asks for; null when it is not one of ours. */
export function statusFilterOf(
  model: RowsFilterModel,
  columnId: string,
): ValidationStatus | null {
  const filter = model[columnId] as
    { type?: unknown; filter?: unknown } | undefined;
  if (filter?.type !== "equals") return null;
  return isValidationStatus(filter.filter) ? filter.filter : null;
}

/** The column filter for a status; null clears it. */
export function statusFilterModel(status: ValidationStatus | null) {
  return status === null
    ? null
    : { filterType: "text", type: "equals", filter: status };
}
