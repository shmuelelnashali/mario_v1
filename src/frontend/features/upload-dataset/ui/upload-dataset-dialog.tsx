"use client";

import { UploadIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";

import { useUploadDatasetWizard } from "../model/use-upload-dataset-wizard";
import { useUploadDialogMode } from "../model/use-upload-dialog-mode";
import { UploadDialogBody } from "./upload-dialog-body";

function UploadTriggerButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <Button type="button" disabled={disabled}>
      <UploadIcon aria-hidden />
      {copy.datasets.upload}
    </Button>
  );
}

function isDismissLocked(phase: string, isBusy: boolean): boolean {
  return phase !== "idle" || isBusy;
}

function UploadDatasetDialogInner() {
  const searchParams = useSearchParams();
  const wizard = useUploadDatasetWizard();
  const resumeId =
    searchParams.get("uploadIds") ?? searchParams.get("uploadId");
  const [dismissedResumeId, setDismissedResumeId] = useState<string | null>(
    null,
  );
  const [isManuallyOpen, setIsManuallyOpen] = useState(false);
  const isResumeOpen = Boolean(resumeId) && resumeId !== dismissedResumeId;
  const isOpen = isManuallyOpen || isResumeOpen;
  const isLocked = isDismissLocked(wizard.uploadPhase, wizard.isBusy);
  const dismissGeneration = wizard.dismissGeneration ?? 0;
  const seenDismiss = useRef(dismissGeneration);
  const { mode, selectedSourceId, setMode, selectApiSource, reset } =
    useUploadDialogMode({ forceManual: isResumeOpen });

  useEffect(() => {
    if (dismissGeneration === seenDismiss.current) {
      return;
    }
    seenDismiss.current = dismissGeneration;
    setIsManuallyOpen(false);
    setDismissedResumeId(resumeId);
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset is recreated each render; dismissGeneration is the sole trigger
  }, [dismissGeneration, resumeId]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isLocked) {
      return;
    }
    if (!nextOpen) {
      setDismissedResumeId(resumeId);
      setIsManuallyOpen(false);
      reset();
      void wizard.startOver();
      return;
    }
    setIsManuallyOpen(true);
  }

  function blockDismiss(event: { preventDefault: () => void }) {
    if (isLocked) {
      event.preventDefault();
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button">
          <UploadIcon aria-hidden />
          {copy.datasets.upload}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="top-8 flex h-[min(40rem,calc(100vh-4rem))] w-full max-w-[calc(100%-2rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        showCloseButton={!isLocked}
        onInteractOutside={blockDismiss}
        onEscapeKeyDown={blockDismiss}
      >
        <DialogHeader className="shrink-0 p-4">
          <DialogTitle>{copy.upload.title}</DialogTitle>
          <DialogDescription>{copy.upload.subtitle}</DialogDescription>
        </DialogHeader>
        <div className="overflow-anchor-none min-h-0 flex-1 overflow-y-auto">
          <UploadDialogBody
            mode={mode}
            selectedSourceId={selectedSourceId}
            wizard={wizard}
            onSetModeAction={setMode}
            onSelectApiSourceAction={selectApiSource}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UploadDatasetDialog() {
  return (
    <Suspense fallback={<UploadTriggerButton disabled />}>
      <UploadDatasetDialogInner />
    </Suspense>
  );
}
