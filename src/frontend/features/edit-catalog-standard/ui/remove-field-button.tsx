"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  invalidateStandardOnStale,
  standardErrorMessage,
  useDeleteTableField,
  type TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

const cardCopy = copy.standard.editor.card;

type RemoveFieldButtonProps = {
  catalogId: string;
  field: TableField;
  /** Labels of fields that use this one as their parent; any of them blocks removal. */
  childLabels: readonly string[];
  onRemoved: () => void;
};

export function RemoveFieldButton({
  catalogId,
  field,
  childLabels,
  onRemoved,
}: RemoveFieldButtonProps) {
  const queryClient = useQueryClient();
  const remove = useDeleteTableField({ catalogId });
  const [isOpen, setIsOpen] = useState(false);
  const isBlocked = childLabels.length > 0;

  return (
    <>
      <Button
        onClick={() => {
          remove.reset();
          setIsOpen(true);
        }}
        type="button"
        variant="destructive"
      >
        {cardCopy.remove}
      </Button>
      {isBlocked ? (
        <ConfirmDialog
          confirmLabel={cardCopy.removeBlockedAck}
          description={`${cardCopy.removeBlocked} ${childLabels.join(", ")}`}
          onConfirm={() => setIsOpen(false)}
          onOpenChange={setIsOpen}
          open={isOpen}
          title={cardCopy.removeTitle}
        />
      ) : (
        <ConfirmDialog
          confirmLabel={cardCopy.remove}
          description={cardCopy.removeDescription}
          errorMessage={
            remove.error ? standardErrorMessage(remove.error) : null
          }
          isPending={remove.isPending}
          onConfirm={() =>
            remove.mutate(
              { fieldId: field.id, rowVersion: field.row_version },
              {
                onSuccess: () => {
                  setIsOpen(false);
                  onRemoved();
                },
                onError: (error) =>
                  invalidateStandardOnStale(queryClient, error, catalogId),
              },
            )
          }
          onOpenChange={setIsOpen}
          open={isOpen}
          pendingLabel={cardCopy.removePending}
          title={cardCopy.removeTitle}
        />
      )}
    </>
  );
}
