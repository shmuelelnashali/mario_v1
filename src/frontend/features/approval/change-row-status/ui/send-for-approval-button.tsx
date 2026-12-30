"use client";

import { SendIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { SelectionChangedError, sendSelection } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

const text = copy.processing.sendForApproval;

type SendForApprovalButtonProps = {
  datasetId: string;
  /** How many rows are selected; the server refuses any other number. */
  selected: number;
  /** Rows were sent, or the selection is not what was shown: reload. */
  onSent: () => void;
};

/** Sends the selected rows to the team lead, after a confirmation. */
export function SendForApprovalButton({
  datasetId,
  selected,
  onSent,
}: SendForApprovalButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const send = async () => {
    setIsPending(true);
    try {
      const { sent, skipped } = await sendSelection(datasetId, selected);
      const skippedText =
        skipped > 0
          ? `${skipped.toLocaleString()} ${text.skippedSuffix}`
          : undefined;
      if (sent > 0) {
        toast.success(
          `${text.sentPrefix} ${sent.toLocaleString()} ${text.sentSuffix}`,
          { description: skippedText },
        );
      } else {
        toast.error(text.noneSent, { description: skippedText });
      }
      onSent();
    } catch (error) {
      if (error instanceof SelectionChangedError) {
        toast.error(copy.processing.cellEdit.selection.changed);
        onSent();
      } else {
        toast.error(text.failed);
      }
    } finally {
      setIsPending(false);
      setIsOpen(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        size="xs"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <SendIcon aria-hidden />
        {text.button}
      </Button>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!isPending) setIsOpen(open);
        }}
        title={text.title}
        description={`${text.descriptionPrefix} ${selected.toLocaleString()}. ${text.description}`}
        confirmLabel={text.confirm}
        pendingLabel={text.pending}
        confirmVariant="default"
        isPending={isPending}
        onConfirm={() => {
          void send();
        }}
      />
    </>
  );
}
