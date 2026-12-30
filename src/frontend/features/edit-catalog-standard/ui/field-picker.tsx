"use client";

import { useState } from "react";

import { pickableFields } from "../lib/pickable-fields";
import type { FieldDefinition, TableField } from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

const addCopy = copy.standard.editor.add;

type FieldPickerProps = {
  definitions: readonly FieldDefinition[];
  catalogId: string;
  tableFields: readonly TableField[];
  selectedId: string | null;
  onSelect: (definitionId: string) => void;
};

function statusBadge(status: FieldDefinition["status"]): string | null {
  if (status === "proposed") return addCopy.pendingApproval;
  if (status === "rejected") return addCopy.rejected;
  return null;
}

/** Searchable list of library fields (listbox); fields already in the table, and fields not yet approved, are disabled. */
export function FieldPicker({
  definitions,
  catalogId,
  tableFields,
  selectedId,
  onSelect,
}: FieldPickerProps) {
  const [search, setSearch] = useState("");
  const items = pickableFields({ definitions, catalogId, tableFields, search });

  return (
    <div className="flex flex-col gap-2">
      <Input
        aria-label={addCopy.pickSearch}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={addCopy.pickSearch}
        type="search"
        value={search}
      />
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{addCopy.pickEmpty}</p>
      ) : (
        <ul
          aria-label={addCopy.pickLabel}
          className="flex max-h-60 flex-col gap-1 overflow-y-auto"
        >
          {items.map(({ definition, isInTable }) => {
            const badge = statusBadge(definition.status);
            return (
              <li key={definition.id}>
                <button
                  aria-pressed={definition.id === selectedId}
                  className={cn(
                    "hover:bg-muted flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-sm disabled:cursor-not-allowed disabled:opacity-50",
                    definition.id === selectedId && "border-primary",
                  )}
                  disabled={isInTable || definition.status !== "approved"}
                  onClick={() => onSelect(definition.id)}
                  type="button"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{definition.label_he}</span>
                    <code className="text-muted-foreground text-xs" dir="ltr">
                      {definition.key}
                    </code>
                  </span>
                  {isInTable ? (
                    <Badge variant="outline">{addCopy.alreadyInTable}</Badge>
                  ) : badge ? (
                    <Badge variant="secondary">{badge}</Badge>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
