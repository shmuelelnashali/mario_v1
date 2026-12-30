import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import type { useUploadDatasetWizard } from "../model/use-upload-dataset-wizard";
import { UploadDatasetWizard } from "./upload-dataset-wizard";

function wizard(
  overrides: Partial<ReturnType<typeof useUploadDatasetWizard>> = {},
): ReturnType<typeof useUploadDatasetWizard> {
  return {
    files: [],
    chosenFileName: null,
    catalogId: "",
    setCatalogId: vi.fn(),
    uploadId: null,
    datasetId: null,
    runId: null,
    error: null,
    uploadErrorKind: null,
    isBusy: false,
    isHydrating: false,
    uploadPhase: "idle",
    canSubmit: false,
    catalogsQuery: {
      data: [{ id: "CAT-1", display_name: "כבישים" }],
      error: null,
      isError: false,
      isPending: false,
      isLoading: false,
      isSuccess: true,
      status: "success",
    },
    runProgress: {
      status: "queued",
      progress: 0,
      stage: null,
      errorMessage: null,
      isLoading: false,
    },
    chooseFiles: vi.fn(),
    removeFile: vi.fn(),
    openUpload: vi.fn(),
    openUploadBatch: vi.fn(),
    cancelUpload: vi.fn(),
    submitUpload: vi.fn(),
    noteFileRun: vi.fn(),
    startOver: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useUploadDatasetWizard>;
}

describe("UploadDatasetWizard", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the file, the catalog, and import inside the dialog body", () => {
    render(
      <TooltipProvider>
        <UploadDatasetWizard wizard={wizard()} />
      </TooltipProvider>,
    );
    expect(screen.getByText(copy.upload.dropHint)).toBeInTheDocument();
    expect(screen.getByText(copy.upload.catalog)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.uploadFiles }),
    ).toBeDisabled();
    expect(screen.queryByText("עמודות")).not.toBeInTheDocument();
    expect(screen.queryByText("תצוגה מקדימה")).not.toBeInTheDocument();
    expect(screen.queryByText("תוצאות")).not.toBeInTheDocument();
    expect(screen.queryByText("קבצים שהועלו")).not.toBeInTheDocument();
  });

  it("shows a top error on the upload form", () => {
    render(
      <TooltipProvider>
        <UploadDatasetWizard
          wizard={wizard({
            error: copy.upload.inspectFailed,
            uploadPhase: "idle",
            uploadErrorKind: "inspect",
            canSubmit: true,
            catalogId: "CAT-1",
            files: [
              {
                id: "file-1",
                file: null,
                name: "cities.csv",
                sizeBytes: 4,
                extensionLabel: "CSV",
                supported: true,
                selected: true,
                status: "inspected",
                uploadId: "UPL-1",
                datasetId: null,
                runId: null,
                error: null,
                uploadProgress: null,
                inspectProgress: null,
              },
            ],
          })}
        />
      </TooltipProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      copy.upload.inspectFailed,
    );
    expect(
      screen.getByRole("button", { name: copy.upload.uploadFiles }),
    ).toBeInTheDocument();
  });

  it("shows the restored single-file import progress", () => {
    render(
      <TooltipProvider>
        <UploadDatasetWizard
          wizard={wizard({
            runId: "RUN-1",
            datasetId: "DST-1",
            uploadPhase: "importing",
            isBusy: true,
          })}
        />
      </TooltipProvider>,
    );

    expect(
      screen.getByRole("region", { name: copy.upload.overallProgress }),
    ).toBeInTheDocument();
  });

  it("shows the resume status while hydrating and hides the form", () => {
    render(
      <TooltipProvider>
        <UploadDatasetWizard
          wizard={wizard({ isHydrating: true, isBusy: true })}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText(copy.upload.resumeLoading)).toBeInTheDocument();
    expect(screen.queryByText(copy.upload.dropHint)).not.toBeInTheDocument();
  });
});
