"use client";

import type { ICellRendererParams } from "ag-grid-community";
import { Undo2Icon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { APPROVAL_NOTE_COLUMN, ENTITY_STATUS_COLUMN } from "@/entities/dataset";
import type { DatasetRow, RowPermissions } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

import { rowActions } from "../model/row-actions";
import type { RowAction } from "../model/row-actions";
import { runRowAction } from "../model/run-row-action";

import { RowNote } from "./row-note";

/** What the cell needs from the grid, handed over in its `context`. */
export type RowStatusGridContext = {
  datasetId: string;
  permissions: RowPermissions;
  /** The row moved, or is not what was shown: reload. */
  onRowMoved: () => void;
  /** Returning needs a note, asked for in a dialog outside the grid. */
  onReturnRow: (rowId: string) => void;
};

const text = copy.processing.rowStatus;

/** The row's next steps, as buttons. */
export function RowStatusCell({
  data,
  context,
}: ICellRendererParams<DatasetRow, unknown, RowStatusGridContext>) {
  const [isPending, setIsPending] = useState(false);
  if (!data) {
    // A loading placeholder: no row to move yet.
    return null;
  }
  const { datasetId, permissions, onRowMoved, onReturnRow } = context;

  const run = async (action: RowAction) => {
    if (action === "return") {
      onReturnRow(data.row_id);
      return;
    }
    setIsPending(true);
    await runRowAction(datasetId, data.row_id, action);
    setIsPending(false);
    onRowMoved();
  };

  const status = data[ENTITY_STATUS_COLUMN];
  const steps = rowActions(status, permissions);
  // Only a team lead can reopen it; everyone else is told it is done.
  const isApprovedNote = status === "approved" && steps.length === 0;
  const note = data[APPROVAL_NOTE_COLUMN];

  return (
    // Full width, or AG Grid's cell shrinks it to its buttons and centering
    // has no room to act.
    <div className="relative flex h-full w-full items-center justify-center gap-1">
      {isApprovedNote && (
        <StatusBadge className={APPROVED_TINT}>{text.approved}</StatusBadge>
      )}
      {steps.map(({ action, isEnabled }) =>
        action === "withdraw" || action === "reopen" ? (
          <StatusWithUndo
            key={action}
            {...UNDO_STEPS[action]}
            isPending={isPending}
            onUndo={() => {
              void run(action);
            }}
          />
        ) : (
          <Button
            key={action}
            type="button"
            size="xs"
            // Not ready yet: lighter than a busy button, so it reads as off.
            // A button is solid; a soft tint is a status. So the team lead's
            // reject is solid red, beside a solid black approve.
            className={cn(
              // A row is 24px high: a 24px button touches its borders, so 22px.
              "h-[22px] cursor-pointer",
              !isEnabled && "disabled:opacity-30",
              action === "return" &&
                "bg-red-600 text-white hover:bg-red-600/80",
            )}
            disabled={isPending || !isEnabled}
            onClick={() => {
              void run(action);
            }}
          >
            {text.actions[action]}
          </Button>
        ),
      )}
      {typeof note === "string" && note.trim() !== "" && (
        // Off to the side, so the buttons stay centred like every other row's.
        <span className="absolute end-0 top-1/2 flex -translate-y-1/2">
          <RowNote note={note} />
        </span>
      )}
    </div>
  );
}

/** The steps that take back the last one: said as where the row is. */
// Sent in blue, approved in green, whoever looks at it.
const SENT_TINT =
  "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200";
const APPROVED_TINT =
  "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200";

const UNDO_STEPS = {
  // A sent row, to the editor who sent it.
  withdraw: { label: text.sent, hint: text.withdrawHint, tint: SENT_TINT },
  // An approved row, to the team lead.
  reopen: { label: text.approved, hint: text.reopenHint, tint: APPROVED_TINT },
};

/**
 * Where the row is, in a soft tint and shaped like the button it replaces,
 * and a round button to take that step back.
 */
function StatusWithUndo({
  label,
  hint,
  tint,
  isPending,
  onUndo,
}: {
  label: string;
  hint: string;
  tint: string;
  isPending: boolean;
  onUndo: () => void;
}) {
  return (
    <>
      <StatusBadge className={tint}>{label}</StatusBadge>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            size="icon-xs"
            // A row is 24px high: a 24px circle touches the cell's borders
            // and gets clipped, so keep it a little smaller.
            className="size-5 cursor-pointer rounded-full"
            aria-label={hint}
            disabled={isPending}
            onClick={onUndo}
          >
            <Undo2Icon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
      </Tooltip>
    </>
  );
}

/** A status said in the cell, dark on a soft tint, the send button's size. */
function StatusBadge({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center rounded-[min(var(--radius-md),10px)] px-2 text-xs font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}
