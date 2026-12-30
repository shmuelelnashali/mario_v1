"use client";

import { useState } from "react";
import { toast } from "sonner";

import { returnRows } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";

const text = copy.approvals.returnDialog;

type ReturnRowsDialogProps = {
  datasetId: string;
  /** Mounted only while open, so each return starts with an empty note. */
  rowIds: string[];
  onClose: () => void;
  onReturned: () => void;
};

/** Sends rows back to the editor with a note saying what to fix. */
export function ReturnRowsDialog({
  datasetId,
  rowIds,
  onClose,
  onReturned,
}: ReturnRowsDialogProps) {
  const [note, setNote] = useState("");
  const [isPending, setIsPending] = useState(false);

  const submit = async () => {
    setIsPending(true);
    try {
      const returned = await returnRows(datasetId, rowIds, note.trim());
      toast.success(
        `${text.returnedPrefix} ${returned.toLocaleString()} ${text.returnedSuffix}`,
      );
      onReturned();
      onClose();
    } catch {
      toast.error(text.failed);
      setIsPending(false);
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {text.countPrefix} {rowIds.length.toLocaleString()}.{" "}
            {text.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Textarea
          aria-label={text.note}
          placeholder={text.note}
          maxLength={1000}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {copy.common.cancel}
          </AlertDialogCancel>
          <Button
            type="button"
            disabled={isPending || note.trim() === ""}
            onClick={() => {
              void submit();
            }}
          >
            {isPending ? text.pending : text.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
