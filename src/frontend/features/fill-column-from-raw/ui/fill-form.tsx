/**
 * The fill dialog's form: raw column, write mode and scope, started from the
 * column's recorded mapping when it has one. Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import { useState } from "react";

import type { DatasetGridColumn } from "@/entities/dataset";
import type { ColumnFillBody, ColumnMapping } from "@/shared/api/generated";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { DialogFooter } from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

import {
  ALL_TABLES,
  initialChoice,
  mappingForScope,
} from "../lib/mapping-form";
import type { FillChoice, FillTable } from "../lib/mapping-form";
import { CurrentMappings, FillScopeSelect } from "./fill-mapping";

const text = copy.processing.fillColumn;

export type FillBody = Required<ColumnFillBody>;

/** Starting the fill, as the form shows it. The run itself is followed on the page. */
export type FillRun = {
  /** The fill is being started. */
  isPending: boolean;
  /** The fill did not start. */
  isError: boolean;
  /** Another run is followed on the page: one at a time. */
  isBusy: boolean;
  start: (body: FillBody) => void;
};

/**
 * The table the fill covers; null for all of them and the rows not yet
 * assigned. A column only one table fills from the raw data fills that one.
 */
function targetTableOf(
  tables: readonly FillTable[],
  scope: string,
): string | null {
  const only = tables.length === 1 ? tables[0] : undefined;
  if (only) return only.id;
  return scope === ALL_TABLES ? null : scope;
}

function RunStatus({ run }: { run: FillRun }) {
  if (run.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {text.startFailed}
      </p>
    );
  }
  return run.isBusy ? (
    <p role="status" className="text-muted-foreground text-sm">
      {copy.processing.backgroundRun.busy}
    </p>
  ) : null;
}

type FillFormProps = {
  target: DatasetGridColumn;
  tables: readonly FillTable[];
  /** The column's recorded mappings, in the tables that fill it. */
  own: readonly ColumnMapping[];
  /** The raw columns to pick the source from. */
  rawColumns: readonly string[];
  run: FillRun;
  onClose: () => void;
};

export function FillForm({
  target,
  tables,
  own,
  rawColumns,
  run,
  onClose,
}: FillFormProps) {
  const [choice, setChoice] = useState<FillChoice>(() =>
    initialChoice({ own, tables, rawColumns }),
  );
  const isEditing = own.length > 0;

  // Picking a table that has a mapping shows that mapping, to edit.
  const changeScope = (scope: string) => {
    const mapping = mappingForScope({ own, tables, scope });
    setChoice((current) =>
      mapping && rawColumns.includes(mapping.raw_column)
        ? {
            rawColumn: mapping.raw_column,
            writeMode: mapping.write_mode,
            scope,
          }
        : { ...current, scope },
    );
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fill-raw-column">{text.rawColumn}</Label>
        <NativeSelect
          id="fill-raw-column"
          value={choice.rawColumn}
          disabled={run.isPending}
          onChange={(event) => {
            setChoice({ ...choice, rawColumn: event.target.value });
          }}
        >
          <option value="">{text.chooseRawColumn}</option>
          {rawColumns.map((column) => (
            <option key={column} value={column}>
              {column}
            </option>
          ))}
        </NativeSelect>
        <Label htmlFor="fill-write-mode">{text.writeMode}</Label>
        <NativeSelect
          id="fill-write-mode"
          value={choice.writeMode}
          disabled={run.isPending}
          onChange={(event) => {
            setChoice({
              ...choice,
              writeMode:
                event.target.value === "overwrite" ? "overwrite" : "only_empty",
            });
          }}
        >
          <option value="only_empty">{text.onlyEmpty}</option>
          <option value="overwrite">{text.overwrite}</option>
        </NativeSelect>
        <FillScopeSelect
          tables={tables}
          value={choice.scope}
          isDisabled={run.isPending}
          onChange={changeScope}
        />
      </div>
      <CurrentMappings own={own} tables={tables} />
      <RunStatus run={run} />
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={run.isPending}
          onClick={onClose}
        >
          {text.cancel}
        </Button>
        <Button
          type="button"
          disabled={choice.rawColumn === "" || run.isPending || run.isBusy}
          onClick={() => {
            run.start({
              field_key: target.id,
              raw_column: choice.rawColumn,
              write_mode: choice.writeMode,
              target_table_id: targetTableOf(tables, choice.scope),
            });
          }}
        >
          {isEditing ? text.update : text.submit}
        </Button>
      </DialogFooter>
    </>
  );
}
