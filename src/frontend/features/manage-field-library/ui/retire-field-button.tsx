"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  fieldsErrorMessage,
  invalidateFieldsOnStale,
  useRetireFieldDefinition,
  type FieldDefinition,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

type RetireFieldButtonProps = {
  field: FieldDefinition;
};

export function RetireFieldButton({ field }: RetireFieldButtonProps) {
  const queryClient = useQueryClient();
  const retireMutation = useRetireFieldDefinition(field.id);
  const [isOpen, setIsOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function onConfirm() {
    setErrorMessage(null);
    try {
      await retireMutation.mutateAsync({ rowVersion: field.row_version });
      setIsOpen(false);
    } catch (error) {
      setErrorMessage(fieldsErrorMessage(error));
      invalidateFieldsOnStale(queryClient, error);
    }
  }

  return (
    <>
      <Button
        onClick={() => {
          setErrorMessage(null);
          setIsOpen(true);
        }}
        type="button"
        variant="destructive"
      >
        {copy.standard.library.retire.action}
      </Button>
      <ConfirmDialog
        confirmLabel={copy.standard.library.retire.confirm}
        description={copy.standard.library.retire.description}
        errorMessage={errorMessage}
        isPending={retireMutation.isPending}
        onConfirm={() => void onConfirm()}
        onOpenChange={setIsOpen}
        open={isOpen}
        pendingLabel={copy.standard.library.retire.pending}
        title={copy.standard.library.retire.title}
      />
    </>
  );
}
