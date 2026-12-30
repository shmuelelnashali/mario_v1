"use client";

import { useId, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useWatch } from "react-hook-form";

import { matchesFieldSearch, moveKey } from "../lib/field-list";
import { focusNeighborRow } from "../lib/keep-focus";
import type { ViewQueryField } from "../model/view-query-fields";
import type { ViewQueryFormValues } from "../model/view-query-schema";
import { ViewQueryFieldName } from "./view-query-field-name";
import { ViewQueryFieldSearch } from "./view-query-field-search";
import { ViewQueryGroup } from "./view-query-group";
import { ViewQuerySelectedFields } from "./view-query-selected-fields";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { FormDescription, FormField, FormItem } from "@/shared/ui/form";

const formCopy = copy.catalogs.views.form;

type ViewQueryFieldPanelsProps = {
  form: UseFormReturn<ViewQueryFormValues>;
  fields: readonly ViewQueryField[];
  isLocked: boolean;
  onFieldKeysChange: (fieldKeys: string[]) => void;
};

export function ViewQueryFieldPanels({
  form,
  fields,
  isLocked,
  onFieldKeysChange,
}: ViewQueryFieldPanelsProps) {
  const selectedKeys = useWatch({ control: form.control, name: "field_keys" });
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const selected = selectedKeys.flatMap((key) => byKey.get(key) ?? []);
  const available = fields.filter((field) => !selectedKeys.includes(field.key));

  return (
    <FormField
      control={form.control}
      name="field_keys"
      render={({ field }) => (
        <FormItem>
          <ViewQueryGroup focusRef={field.ref} label={formCopy.fields}>
            <FormDescription>{formCopy.orderWarning}</FormDescription>
            <div className="grid gap-3 sm:grid-cols-2">
              <AvailableFields
                fields={available}
                onAdd={(keys) => onFieldKeysChange([...selectedKeys, ...keys])}
              />
              <ViewQuerySelectedFields
                fields={selected}
                isLocked={isLocked}
                onMove={(fromIndex, toIndex) =>
                  onFieldKeysChange(moveKey(selectedKeys, fromIndex, toIndex))
                }
                onRemove={(key) =>
                  onFieldKeysChange(selectedKeys.filter((item) => item !== key))
                }
                onRemoveAll={() => onFieldKeysChange([])}
              />
            </div>
          </ViewQueryGroup>
        </FormItem>
      )}
    />
  );
}

function AvailableFields({
  fields,
  onAdd,
}: {
  fields: readonly ViewQueryField[];
  onAdd: (keys: string[]) => void;
}) {
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const visible = fields.filter((field) => matchesFieldSearch(field, search));
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium" id={titleId}>
          {formCopy.availableFields}
        </p>
        <Button
          disabled={fields.length === 0}
          onClick={() => {
            searchRef.current?.focus();
            onAdd(fields.map((field) => field.key));
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {formCopy.addAllFields}
        </Button>
      </div>
      <ViewQueryFieldSearch
        inputRef={searchRef}
        onChange={setSearch}
        panelTitle={formCopy.availableFields}
        value={search}
      />
      <ul
        aria-labelledby={titleId}
        className="flex max-h-48 flex-col gap-1 overflow-auto"
      >
        {visible.map((field) => (
          <li key={field.key}>
            <button
              aria-label={`${formCopy.addField}: ${field.label} (${field.key})`}
              className="hover:bg-muted focus-visible:ring-ring w-full rounded-md px-2 py-1 text-start text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-inset"
              onClick={(event) => {
                focusNeighborRow(event.currentTarget, searchRef.current);
                onAdd([field.key]);
              }}
              type="button"
            >
              <ViewQueryFieldName field={field} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
