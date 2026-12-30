"use client";

import { Loader2Icon } from "lucide-react";

import { copy } from "@/shared/copy";

import { buildUnifiedUploadProgress } from "../model/build-unified-upload-progress";
import type { UnifiedUploadProgressView } from "../model/upload-progress";
import { parseRunStartedAt } from "../model/upload-progress";
import { useProgressNow } from "../model/use-progress-now";
import type { useUploadDatasetWizard } from "../model/use-upload-dataset-wizard";
import { WizardUploadStep } from "./wizard-upload-step";

type Wizard = ReturnType<typeof useUploadDatasetWizard>;

type UploadDatasetWizardProps = {
  wizard: Wizard;
  onBackAction?: () => void;
};

function progressViewFromWizard(
  wizard: Wizard,
  nowMs: number,
): UnifiedUploadProgressView {
  return buildUnifiedUploadProgress({
    phase: wizard.uploadPhase,
    errorKind: wizard.uploadErrorKind,
    uploadProgress: null,
    inspectProgress: null,
    uploadStartedAtMs: null,
    runStartedAtMs: parseRunStartedAt(wizard.runProgress.startedAt),
    nowMs,
    layers: wizard.progressLayers ?? [],
    stage: wizard.runProgress.stage,
    runStatus: wizard.runProgress.status,
    errorMessage: wizard.error,
    measuredLoaded: wizard.runProgress.measuredLoaded,
    measuredTotal: wizard.runProgress.measuredTotal,
    measuredUnit: wizard.runProgress.measuredUnit,
  });
}

function ResumeLoading() {
  return (
    <div className="text-muted-foreground flex items-center gap-2 text-sm">
      <Loader2Icon className="size-4 animate-spin" aria-hidden />
      <span role="status">{copy.upload.resumeLoading}</span>
    </div>
  );
}

export function UploadDatasetWizard({
  wizard,
  onBackAction,
}: UploadDatasetWizardProps) {
  const isSingleResume = Boolean(wizard.runId) && wizard.files.length === 0;
  const isProgressVisible =
    isSingleResume &&
    (wizard.uploadPhase !== "idle" || wizard.uploadErrorKind !== null);
  const nowMs = useProgressNow(isProgressVisible);
  const progressView = isProgressVisible
    ? progressViewFromWizard(wizard, nowMs)
    : null;
  const hasTopError = Boolean(wizard.error) && !progressView?.isFailed;

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-4">
      {hasTopError ? (
        <p className="text-destructive text-sm" role="alert">
          {wizard.error}
        </p>
      ) : null}

      {wizard.isHydrating ? (
        <ResumeLoading />
      ) : (
        <WizardUploadStep
          files={wizard.files}
          chosenFileName={wizard.chosenFileName}
          catalogId={wizard.catalogId}
          catalogs={wizard.catalogsQuery.data}
          uploadPhase={wizard.uploadPhase}
          progressView={progressView}
          uploadErrorKind={wizard.uploadErrorKind}
          isBusy={wizard.isBusy}
          canSubmit={wizard.canSubmit}
          onBackAction={onBackAction}
          onFilesChosenAction={wizard.chooseFiles}
          onRemoveFileAction={wizard.removeFile}
          onCatalogChangeAction={wizard.setCatalogId}
          onSubmitAction={() => {
            void wizard.submitUpload();
          }}
          onCancelAction={wizard.cancelUpload}
          onStartOverAction={() => {
            void wizard.startOver();
          }}
          onFileRunSettledAction={wizard.noteFileRun}
        />
      )}
    </div>
  );
}
