"use client";

import type { useUploadDatasetWizard } from "../model/use-upload-dataset-wizard";
import type { UploadDialogMode } from "../model/types";
import { useFileServiceSources } from "../model/use-file-service-sources";
import { ApiUploadForm } from "./api-upload-form";
import { ApiUploadSourceList } from "./api-upload-source-list";
import { UploadDatasetWizard } from "./upload-dataset-wizard";
import { UploadModeChooser } from "./upload-mode-chooser";

type Wizard = ReturnType<typeof useUploadDatasetWizard>;

type UploadDialogBodyProps = {
  mode: UploadDialogMode;
  selectedSourceId: string | null;
  wizard: Wizard;
  onSetModeAction: (mode: UploadDialogMode) => void;
  onSelectApiSourceAction: (sourceId: string) => void;
};

export function UploadDialogBody({
  mode,
  selectedSourceId,
  wizard,
  onSetModeAction,
  onSelectApiSourceAction,
}: UploadDialogBodyProps) {
  const sourcesQuery = useFileServiceSources(mode === "apiForm");
  if (mode === "choose") {
    return (
      <UploadModeChooser
        onManualAction={() => {
          onSetModeAction("manual");
        }}
        onApiAction={() => {
          onSetModeAction("apiSources");
        }}
      />
    );
  }

  if (mode === "manual") {
    return (
      <UploadDatasetWizard
        wizard={wizard}
        onBackAction={() => {
          onSetModeAction("choose");
        }}
      />
    );
  }

  if (mode === "apiSources") {
    return (
      <ApiUploadSourceList
        onSelectAction={onSelectApiSourceAction}
        onBackAction={() => {
          onSetModeAction("choose");
        }}
      />
    );
  }

  const selectedSource = sourcesQuery.data?.find(
    (source) => source.id === selectedSourceId,
  );
  if (!selectedSource) {
    return null;
  }

  return (
    <ApiUploadForm
      source={selectedSource}
      catalogs={wizard.catalogsQuery.data}
      isBusy={wizard.isBusy}
      onBackAction={() => {
        onSetModeAction("apiSources");
      }}
      onSubmitAction={(request) => {
        onSetModeAction("manual");
        void wizard.submitFileServiceUpload(request);
      }}
    />
  );
}
