"use client";

import { useId, useRef, type RefObject } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useWatch } from "react-hook-form";

import { focusNeighborRow } from "../lib/keep-focus";
import type { ViewQueryFormValues } from "../model/view-query-schema";
import { ViewQueryGroup } from "./view-query-group";
import type { CatalogTable } from "@/entities/catalog";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { FormDescription, FormField, FormItem } from "@/shared/ui/form";

const formCopy = copy.catalogs.views.form;

type ViewQueryTablesFieldProps = {
  form: UseFormReturn<ViewQueryFormValues>;
  tables: readonly CatalogTable[];
  onTableIdsChange: (tableIds: string[]) => void;
};

export function ViewQueryTablesField({
  form,
  tables,
  onTableIdsChange,
}: ViewQueryTablesFieldProps) {
  const selectedIds = useWatch({ control: form.control, name: "table_ids" });
  const selectAllRef = useRef<HTMLButtonElement>(null);
  const byId = new Map(tables.map((table) => [table.id, table]));
  // Shown in the stored order, which is the order of the generated SQL.
  const selected = selectedIds.flatMap((id) => byId.get(id) ?? []);
  const available = tables.filter((table) => !selectedIds.includes(table.id));
  const isAllSelected = tables.length > 0 && available.length === 0;

  return (
    <FormField
      control={form.control}
      name="table_ids"
      render={({ field }) => (
        <FormItem>
          <ViewQueryGroup focusRef={field.ref} label={formCopy.tables}>
            {tables.length === 0 ? (
              <FormDescription>{formCopy.noTables}</FormDescription>
            ) : (
              <>
                <label className="flex items-center gap-2 self-start text-sm">
                  <Checkbox
                    checked={isAllSelected}
                    onCheckedChange={(checked) => {
                      onTableIdsChange(
                        checked === true
                          ? [...selectedIds, ...available.map(({ id }) => id)]
                          : [],
                      );
                    }}
                    ref={selectAllRef}
                  />
                  {formCopy.selectAllTables}
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <AvailableTables
                    fallbackRef={selectAllRef}
                    onPick={(tableId) =>
                      onTableIdsChange([...selectedIds, tableId])
                    }
                    tables={available}
                  />
                  <SelectedTables
                    fallbackRef={selectAllRef}
                    onRemove={(tableId) =>
                      onTableIdsChange(
                        selectedIds.filter((id) => id !== tableId),
                      )
                    }
                    tables={selected}
                  />
                </div>
              </>
            )}
          </ViewQueryGroup>
        </FormItem>
      )}
    />
  );
}

type TableListProps = {
  tables: readonly CatalogTable[];
  fallbackRef: RefObject<HTMLButtonElement | null>;
};

function AvailableTables({
  tables,
  fallbackRef,
  onPick,
}: TableListProps & { onPick: (tableId: string) => void }) {
  const titleId = useId();
  return (
    <div className="flex flex-col gap-1 rounded-lg border p-2">
      <p className="text-sm font-medium" id={titleId}>
        {formCopy.availableTables}
      </p>
      <ul aria-labelledby={titleId} className="flex flex-col gap-1">
        {tables.map((table) => (
          <li key={table.id}>
            <button
              className="hover:bg-muted focus-visible:ring-ring w-full rounded-md px-2 py-1 text-start text-sm outline-hidden focus-visible:ring-2"
              onClick={(event) => {
                focusNeighborRow(event.currentTarget, fallbackRef.current);
                onPick(table.id);
              }}
              type="button"
            >
              <bdi>{table.display_name}</bdi>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SelectedTables({
  tables,
  fallbackRef,
  onRemove,
}: TableListProps & { onRemove: (tableId: string) => void }) {
  const titleId = useId();
  return (
    <div className="flex flex-col gap-1 rounded-lg border p-2">
      <p className="text-sm font-medium" id={titleId}>
        {formCopy.selectedTables}
      </p>
      <ul aria-labelledby={titleId} className="flex flex-col gap-1">
        {tables.map((table) => (
          <li
            className="flex items-center justify-between gap-2 text-sm"
            key={table.id}
          >
            <bdi>{table.display_name}</bdi>
            <Button
              aria-label={`${formCopy.removeTable}: ${table.display_name}`}
              onClick={(event) => {
                focusNeighborRow(event.currentTarget, fallbackRef.current);
                onRemove(table.id);
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              {formCopy.removeTable}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
