"use client";

import { cn } from "cn";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

import type { UploadBatchItem } from "../model/upload-batch";
import type { UnifiedUploadProgressView } from "../model/upload-progress";
import type { UploadBusyPhase, UploadErrorKind } from "../model/wizard";
import { UploadBatchProgress } from "./upload-batch-progress";
import { UploadDropzone } from "./upload-dropzone";
import { UploadFileList } from "./upload-file-list";
import { UploadProgressSteps } from "./upload-progress-steps";

type CatalogOption = {
  id: string;
  display_name: string;
};

type WizardUploadStepProps = {
  files: readonly UploadBatchItem[];
  chosenFileName: string | null;
  catalogId: string;
  catalogs: CatalogOption[] | undefined;
  uploadPhase: UploadBusyPhase;
  progressView: UnifiedUploadProgressView | null;
  uploadErrorKind: UploadErrorKind;
  isBusy: boolean;
  canSubmit: boolean;
  onBackAction?: () => void;
  onFilesChosenAction: (files: File[]) => void;
  onRemoveFileAction: (id: string) => void;
  onCatalogChangeAction: (catalogId: string) => void;
  onSubmitAction: () => void;
  onCancelAction: () => void;
  onStartOverAction: () => void;
  onFileRunSettledAction: (
    itemId: string,
    status: string,
    errorMessage: string | null,
  ) => void;
};

function CatalogField({
  catalogId,
  catalogs,
  isBusy,
  onCatalogChange,
}: {
  catalogId: string;
  catalogs: CatalogOption[] | undefined;
  isBusy: boolean;
  onCatalogChange: (catalogId: string) => void;
}) {
  return (
    <label className="flex w-full flex-col gap-2">
      <span className="text-sm font-semibold">{copy.upload.catalog}</span>
      <select
        className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/30 h-12 rounded-lg border px-3 py-2 transition-colors focus-visible:ring-3 focus-visible:outline-none"
        value={catalogId}
        disabled={isBusy}
        onChange={(event) => onCatalogChange(event.target.value)}
      >
        <option value="">—</option>
        {catalogs?.map((catalog) => (
          <option key={catalog.id} value={catalog.id}>
            {catalog.display_name}
          </option>
        ))}
      </select>
      <span className="text-muted-foreground self-end text-xs">
        {copy.upload.mockBadge}
      </span>
    </label>
  );
}

function WizardStepActions({
  shouldShowCancel,
  shouldShowStartOver,
  shouldShowBack,
  onCancel,
  onStartOver,
  onBack,
}: {
  shouldShowCancel: boolean;
  shouldShowStartOver: boolean;
  shouldShowBack: boolean;
  onCancel: () => void;
  onStartOver: () => void;
  onBack?: () => void;
}) {
  return (
    <>
      {shouldShowCancel ? (
        <Button type="button" variant="outline" onClick={onCancel}>
          {copy.upload.cancelUpload}
        </Button>
      ) : null}
      {shouldShowStartOver ? (
        <Button type="button" variant="outline" onClick={onStartOver}>
          {copy.upload.startOver}
        </Button>
      ) : null}
      {shouldShowBack && onBack ? (
        <Button type="button" variant="ghost" onClick={onBack}>
          {copy.upload.back}
        </Button>
      ) : null}
    </>
  );
}

function isBatchBusyPhase(
  files: readonly UploadBatchItem[],
  uploadPhase: UploadBusyPhase,
): boolean {
  return (
    files.length > 0 &&
    (uploadPhase === "uploading" ||
      uploadPhase === "inspecting" ||
      uploadPhase === "importing")
  );
}

function WizardIdleForm({
  files,
  catalogId,
  catalogs,
  isBusy,
  canSubmit,
  onFilesChosenAction,
  onRemoveFileAction,
  onCatalogChangeAction,
  onSubmitAction,
}: Pick<
  WizardUploadStepProps,
  | "files"
  | "catalogId"
  | "catalogs"
  | "isBusy"
  | "canSubmit"
  | "onFilesChosenAction"
  | "onRemoveFileAction"
  | "onCatalogChangeAction"
  | "onSubmitAction"
>) {
  return (
    <>
      <UploadDropzone
        isBusy={isBusy}
        onFilesChosenAction={onFilesChosenAction}
      />
      <UploadFileList files={files} onRemoveAction={onRemoveFileAction} />
      <CatalogField
        catalogId={catalogId}
        catalogs={catalogs}
        isBusy={isBusy}
        onCatalogChange={onCatalogChangeAction}
      />
      <Button
        type="button"
        className="mt-1 h-11 min-w-48 self-center rounded-lg"
        disabled={!canSubmit}
        onClick={onSubmitAction}
      >
        {copy.upload.uploadFiles}
      </Button>
    </>
  );
}

function wizardActionFlags(props: WizardUploadStepProps) {
  return {
    shouldShowStartOver:
      props.uploadPhase === "idle" && props.uploadErrorKind !== null,
    shouldShowCancel:
      props.uploadPhase === "uploading" || props.uploadPhase === "inspecting",
    shouldShowBack:
      Boolean(props.onBackAction) &&
      props.uploadPhase === "idle" &&
      !props.isBusy &&
      !props.progressView &&
      props.files.length === 0,
  };
}

export function WizardUploadStep(props: WizardUploadStepProps) {
  const isBatchBusy = isBatchBusyPhase(props.files, props.uploadPhase);
  const actions = wizardActionFlags(props);

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6">
      <div className="flex w-full max-w-xl flex-col items-center gap-5">
        {props.progressView && !isBatchBusy ? (
          <UploadProgressSteps
            view={props.progressView}
            fileName={props.chosenFileName}
          />
        ) : isBatchBusy ? (
          <UploadBatchProgress
            files={props.files}
            onSettledAction={props.onFileRunSettledAction}
          />
        ) : (
          <WizardIdleForm {...props} />
        )}
        <div
          className={cn(
            "flex w-full",
            props.progressView || isBatchBusy
              ? "justify-end"
              : "justify-center",
          )}
        >
          <WizardStepActions
            shouldShowCancel={actions.shouldShowCancel}
            shouldShowStartOver={actions.shouldShowStartOver}
            shouldShowBack={actions.shouldShowBack}
            onCancel={props.onCancelAction}
            onStartOver={props.onStartOverAction}
            onBack={props.onBackAction}
          />
        </div>
      </div>
    </div>
  );
}
