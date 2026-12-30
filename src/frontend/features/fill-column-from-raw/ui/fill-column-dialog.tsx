/**
 * Dialog: pick the raw column and write mode, and start the fill. It closes
 * at once; the page's progress bar follows the run, a toast tells the counts.
 * A column with a recorded mapping opens on it, to edit.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { MARIO_ID_COLUMN } from "@/entities/dataset";
import type { DatasetGridColumn } from "@/entities/dataset";
import { useRunTracker } from "@/entities/run";
import { copy } from "@/shared/copy";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

import { startColumnFill } from "../api/column-fill";
import {
  columnMappingsKey,
  useColumnMappings,
} from "../api/use-column-mappings";
import { ownMappings } from "../lib/mapping-form";
import type { FillTable } from "../lib/mapping-form";
import { followColumnFill } from "../model/follow-column-fill";
import { FillForm } from "./fill-form";
import type { FillBody } from "./fill-form";

const text = copy.processing.fillColumn;

/** The tables that fill the column from a raw column. */
function rawTablesOf(column: DatasetGridColumn | null): readonly FillTable[] {
  return column?.edit?.raw_tables ?? [];
}

type FillColumnDialogProps = {
  datasetId: string;
  /** The enrichment column to fill; null keeps the dialog closed. */
  target: DatasetGridColumn | null;
  /** The raw table's columns to pick the source from. */
  rawColumns: readonly DatasetGridColumn[];
  onClose: () => void;
  /** The fill ended: the grids reload to show it. */
  onFilled: () => void;
};

/**
 * Fill one enrichment column from a raw column the user picks, in the target
 * tables that fill it from the raw data (all, or one), and record it as their
 * mapping. Runs on the server, followed on the page.
 */
export function FillColumnDialog({
  datasetId,
  target,
  rawColumns,
  onClose,
  onFilled,
}: FillColumnDialogProps) {
  const queryClient = useQueryClient();
  const tracker = useRunTracker();
  const mappings = useColumnMappings(datasetId);
  const tables = rawTablesOf(target);
  const own = ownMappings({
    mappings: mappings.data ?? [],
    fieldKey: target?.id ?? "",
    tables,
  });

  const fill = useMutation({
    mutationFn: (body: FillBody) => startColumnFill(datasetId, body),
    onSuccess: (run, body) => {
      close();
      void followColumnFill({
        runId: run.id,
        fieldKey: body.field_key,
        track: tracker.track,
        onEnded: () => {
          void queryClient.invalidateQueries({
            queryKey: columnMappingsKey(datasetId),
          });
          onFilled();
        },
      });
    },
  });

  const close = () => {
    fill.reset();
    onClose();
  };

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open && !fill.isPending) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {own.length > 0 ? text.editTitle : text.title}: {target?.id}
          </DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        {target && !mappings.isPending ? (
          <FillForm
            key={target.id}
            target={target}
            tables={tables}
            own={own}
            rawColumns={rawColumns
              .filter((column) => column.id !== MARIO_ID_COLUMN)
              .map((column) => column.id)}
            run={{
              isPending: fill.isPending,
              isError: fill.isError,
              isBusy: tracker.isBusy,
              start: fill.mutate,
            }}
            onClose={close}
          />
        ) : (
          <p role="status" className="text-muted-foreground text-sm">
            {text.loading}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
