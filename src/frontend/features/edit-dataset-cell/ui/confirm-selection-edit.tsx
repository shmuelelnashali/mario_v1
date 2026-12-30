"use client";

import { useRef } from "react";

import { copy } from "@/shared/copy";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";

import type { SelectionEdit } from "../lib/selection-edit";

const text = copy.processing.cellEdit.selection;

type ConfirmSelectionEditProps = {
  /** The edit waiting for a yes; null keeps the dialog closed. */
  edit: SelectionEdit | null;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Asks before one edit lands on every selected row, saying how many. The
 * confirm button has the focus, so Enter applies it and Esc backs out.
 */
export function ConfirmSelectionEdit({
  edit,
  isPending,
  onCancel,
  onConfirm,
}: ConfirmSelectionEditProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog
      open={edit !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent
        // An alert dialog focuses Cancel by default; here Enter means yes.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          confirmRef.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{text.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.affectedPrefix}{" "}
            <strong className="text-foreground">
              {edit?.count.toLocaleString()}
            </strong>{" "}
            {text.affectedSuffix}. {text.valuePrefix} «{edit?.columnName}»{" "}
            {text.valueJoin} «{edit?.valueText ?? text.emptyValue}».
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="text-muted-foreground text-xs">{text.enterHint}</p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {copy.common.cancel}
          </AlertDialogCancel>
          {/* Open until the write lands; the caller closes it then. */}
          <AlertDialogAction
            ref={confirmRef}
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isPending ? text.pending : text.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
