"use client";

/**
 * Quick filter on the enrichment grid's validation status: all rows, or only
 * those with errors / warnings / none. Sets the status column's own filter,
 * so the filter bar and the row count follow it like any column filter.
 * Docs (Hebrew): docs/validation.md
 */
import type { ValidationStatus } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { NativeSelect } from "@/shared/ui/native-select";

const text = copy.processing.validation;

const STATUSES: ValidationStatus[] = ["error", "warning", "ok"];

type ValidationFilterProps = {
  value: ValidationStatus | null;
  onChange: (status: ValidationStatus | null) => void;
};

function toStatus(value: string): ValidationStatus | null {
  return STATUSES.find((status) => status === value) ?? null;
}

export function ValidationFilter({ value, onChange }: ValidationFilterProps) {
  return (
    <NativeSelect
      aria-label={text.filterLabel}
      className="h-7 w-auto text-xs"
      onChange={(event) => onChange(toStatus(event.target.value))}
      value={value ?? ""}
    >
      <option value="">{text.filterAll}</option>
      {STATUSES.map((status) => (
        <option key={status} value={status}>
          {text.filterOptions[status]}
        </option>
      ))}
    </NativeSelect>
  );
}
