"use client";

import type { ReactNode } from "react";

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
import { InlineError } from "@/shared/ui/inline-error";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  pendingLabel?: string;
  /** Red by default: most confirmations delete something. */
  confirmVariant?: "default" | "destructive";
  isPending?: boolean;
  isConfirmDisabled?: boolean;
  errorMessage?: string | null;
  errorTraceId?: string;
  children?: ReactNode;
  onConfirm: () => void;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = copy.common.delete,
  pendingLabel = copy.common.deleting,
  confirmVariant = "destructive",
  isPending = false,
  isConfirmDisabled = false,
  errorMessage,
  errorTraceId,
  children,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {errorMessage ? (
          <InlineError message={errorMessage} traceId={errorTraceId} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {copy.common.cancel}
          </AlertDialogCancel>
          {/* Keep the dialog open while the request runs; the caller closes it on success. */}
          <AlertDialogAction
            disabled={isPending || isConfirmDisabled}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
            variant={confirmVariant}
          >
            {isPending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
