/**
 * The fill dialog's scope picker and the column's current mapping.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import type { ColumnMapping } from "@/shared/api/generated";
import { copy } from "@/shared/copy";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

import { ALL_TABLES } from "../lib/mapping-form";
import type { FillTable } from "../lib/mapping-form";

const text = copy.processing.fillColumn;

/**
 * Fill every table that fills the column (and the rows not yet assigned), or
 * one of them. Shown only when there is more than one to choose from.
 */
export function FillScopeSelect({
  tables,
  value,
  isDisabled,
  onChange,
}: {
  tables: readonly FillTable[];
  value: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}) {
  if (tables.length < 2) {
    return null;
  }
  return (
    <>
      <Label htmlFor="fill-scope">{text.scope}</Label>
      <NativeSelect
        id="fill-scope"
        value={value}
        disabled={isDisabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value={ALL_TABLES}>{text.scopeAll}</option>
        {tables.map((table) => (
          <option key={table.id} value={table.id}>
            {table.name}
          </option>
        ))}
      </NativeSelect>
    </>
  );
}

/** Which raw column fills the column now, in each table that has a mapping. */
export function CurrentMappings({
  own,
  tables,
}: {
  own: readonly ColumnMapping[];
  tables: readonly FillTable[];
}) {
  const nameOf = new Map(tables.map((table) => [table.id, table.name]));
  return (
    <section aria-label={text.currentMapping} className="text-sm">
      <p className="text-muted-foreground">{text.currentMapping}</p>
      {own.length === 0 ? (
        <p>{text.noMapping}</p>
      ) : (
        <ul>
          {own.map((mapping) => (
            <li key={mapping.target_table_id}>
              {nameOf.get(mapping.target_table_id)}: {text.fromRaw}{" "}
              <span dir="ltr" className="font-mono">
                {mapping.raw_column}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
