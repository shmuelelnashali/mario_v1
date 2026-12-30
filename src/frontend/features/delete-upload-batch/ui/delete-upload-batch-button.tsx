"use client";

import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

import { deleteUploadBatch } from "../api/delete-upload-batch";

type DeleteUploadBatchButtonProps = {
  batchId: string;
};

export function DeleteUploadBatchButton({
  batchId,
}: DeleteUploadBatchButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function onConfirm() {
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await deleteUploadBatch(batchId);
      setIsOpen(false);
      router.refresh();
    } catch {
      setErrorMessage(copy.datasets.deleteFailed);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={isDeleting}
        onClick={() => {
          setErrorMessage(null);
          setIsOpen(true);
        }}
      >
        {isDeleting ? (
          <Loader2Icon className="animate-spin" aria-hidden />
        ) : (
          <Trash2Icon aria-hidden />
        )}
        {copy.datasets.delete}
      </Button>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title={copy.datasets.delete}
        description={copy.datasets.deleteBatchConfirm}
        isPending={isDeleting}
        errorMessage={errorMessage}
        onConfirm={() => {
          void onConfirm();
        }}
      />
    </>
  );
}
