import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import { UPLOAD_FILE_ACCEPT } from "../lib/allowed-upload-extension";
import { createUploadBatchItems } from "../model/upload-batch";
import { buildUnifiedUploadProgress } from "../model/build-unified-upload-progress";
import type { UploadProgressInput } from "../model/upload-progress";
import { WizardUploadStep } from "./wizard-upload-step";

function fileInput(): HTMLInputElement {
  return screen.getByLabelText(copy.upload.chooseFile);
}

function dropzone() {
  return screen.getByTestId("upload-dropzone");
}

function progressView(overrides: Partial<UploadProgressInput> = {}) {
  return buildUnifiedUploadProgress({
    phase: "uploading",
    errorKind: null,
    uploadProgress: null,
    inspectProgress: null,
    uploadStartedAtMs: 0,
    runStartedAtMs: null,
    nowMs: 0,
    layers: [],
    stage: null,
    runStatus: "queued",
    errorMessage: null,
    ...overrides,
  });
}

function renderStep(
  props: Partial<React.ComponentProps<typeof WizardUploadStep>> = {},
) {
  return render(
    <TooltipProvider>
      <WizardUploadStep
        files={[]}
        chosenFileName={null}
        catalogId=""
        catalogs={[{ id: "CAT-TEST-1", display_name: "כבישים" }]}
        uploadPhase="idle"
        progressView={null}
        uploadErrorKind={null}
        isBusy={false}
        canSubmit={false}
        onFilesChosenAction={vi.fn()}
        onRemoveFileAction={vi.fn()}
        onCatalogChangeAction={vi.fn()}
        onSubmitAction={vi.fn()}
        onCancelAction={vi.fn()}
        onStartOverAction={vi.fn()}
        onFileRunSettledAction={vi.fn()}
        {...props}
      />
    </TooltipProvider>,
  );
}

describe("WizardUploadStep", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the drop hint and choose-file button when idle", () => {
    renderStep();
    expect(screen.getByText(copy.upload.dropHint)).toBeInTheDocument();
    for (const format of copy.upload.formats) {
      expect(screen.getByText(format.label)).toBeInTheDocument();
    }
    expect(screen.queryByText(copy.upload.shpZipHint)).not.toBeInTheDocument();
    const formatLabels: readonly string[] = copy.upload.formats.map(
      (format) => format.label,
    );
    expect(formatLabels.includes("ZIP")).toBe(false);
    expect(
      screen.getByRole("button", { name: copy.upload.shpHintLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.chooseFile }),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.upload.uploading)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.upload.inspecting)).not.toBeInTheDocument();
  });

  it("shows the shapefile note when the exclamation is hovered", async () => {
    renderStep();
    expect(screen.queryByText(copy.upload.shpZipHint)).not.toBeInTheDocument();

    fireEvent.pointerMove(
      screen.getByRole("button", { name: copy.upload.shpHintLabel }),
    );

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      copy.upload.shpZipHint,
    );
  });

  it("opens the file picker when the choose-file button is clicked", async () => {
    const user = userEvent.setup();
    renderStep();
    const input = fileInput();
    const clickSpy = vi.spyOn(input, "click");

    await user.click(
      screen.getByRole("button", { name: copy.upload.chooseFile }),
    );

    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it("opens the file picker once when the empty dropzone area is clicked", () => {
    renderStep();
    const clickSpy = vi.spyOn(fileInput(), "click");

    fireEvent.click(dropzone());

    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it("opens the file picker once when the drop hint text is clicked", () => {
    renderStep();
    const clickSpy = vi.spyOn(fileInput(), "click");

    fireEvent.click(screen.getByText(copy.upload.dropHint));

    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it("does not open the file picker when the format info icon is clicked", () => {
    renderStep();
    const clickSpy = vi.spyOn(fileInput(), "click");

    fireEvent.click(
      screen.getByRole("button", { name: copy.upload.shpHintLabel }),
    );

    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("does not re-open the file picker when the hidden input receives a click", () => {
    renderStep();
    const input = fileInput();
    const clickSpy = vi.spyOn(input, "click");

    fireEvent.click(input);

    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("shows a progress row for each file while the batch is uploading", () => {
    const files = createUploadBatchItems([
      new File(["a,b"], "cities.csv", { type: "text/csv" }),
      new File(["shp"], "roads.shp"),
    ]).map((item) => ({ ...item, status: "uploading" as const }));
    renderStep({
      files,
      uploadPhase: "uploading",
    });
    expect(screen.getByText("cities.csv")).toBeInTheDocument();
    expect(screen.getByText("roads.shp")).toBeInTheDocument();
    expect(screen.queryByText(copy.upload.dropHint)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.upload.chooseFile }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.cancelUpload }),
    ).toBeInTheDocument();
  });

  it("limits the picker to supported extensions and allows several files", () => {
    renderStep();
    expect(fileInput()).toHaveAttribute("accept", UPLOAD_FILE_ACCEPT);
    expect(fileInput()).toHaveAttribute("multiple");
  });

  it("emits every chosen file and clears the input so the same files can be chosen again", async () => {
    const user = userEvent.setup();
    const onFilesChosenAction = vi.fn();
    renderStep({ onFilesChosenAction });
    const input = fileInput();
    const csv = new File(["a,b"], "cities.csv", { type: "text/csv" });
    const shp = new File(["shp"], "roads.shp");

    await user.upload(input, [csv, shp]);

    expect(onFilesChosenAction).toHaveBeenCalledWith([csv, shp]);
    expect(input).toHaveValue("");
  });

  it("emits every dropped file, including mixed types", () => {
    const onFilesChosenAction = vi.fn();
    renderStep({ onFilesChosenAction });
    const csv = new File(["a,b"], "cities.csv", { type: "text/csv" });
    const geojson = new File(["{}"], "parcels.geojson", {
      type: "application/geo+json",
    });
    const zone = dropzone();

    expect(fireEvent.dragOver(zone)).toBe(false);
    fireEvent.drop(zone, { dataTransfer: { files: [csv, geojson] } });

    expect(onFilesChosenAction).toHaveBeenCalledWith([csv, geojson]);
  });

  it("shows name, size, and extension for chosen files", () => {
    const files = createUploadBatchItems([
      new File(["a,b"], "cities.csv", { type: "text/csv" }),
      new File(["x"], "photo.png"),
    ]);
    renderStep({ files });

    expect(screen.getByText(copy.upload.fileListTitle)).toBeInTheDocument();
    expect(screen.getByText("cities.csv")).toBeInTheDocument();
    expect(screen.getByText("photo.png")).toBeInTheDocument();
    expect(screen.getByText("3 B · CSV")).toBeInTheDocument();
    expect(screen.getByText(copy.upload.unsupportedInList)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${copy.upload.removeFile}: cities.csv`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${copy.upload.removeFile}: photo.png`,
      }),
    ).toBeInTheDocument();
  });

  it("keeps the drop target after files are chosen so more files can be added", () => {
    renderStep({
      files: createUploadBatchItems([
        new File(["a,b"], "cities.csv", { type: "text/csv" }),
      ]),
    });

    expect(screen.getByTestId("upload-dropzone")).toBeInTheDocument();
    expect(screen.getByText("cities.csv")).toBeInTheDocument();
  });

  it("hides the drop target while an upload is in progress", () => {
    renderStep({
      files: createUploadBatchItems([
        new File(["a,b"], "cities.csv", { type: "text/csv" }),
      ]),
      uploadPhase: "uploading",
    });

    expect(screen.queryByTestId("upload-dropzone")).not.toBeInTheDocument();
  });

  it("shows a restored import on the single-file progress view", () => {
    const onCancelAction = vi.fn();
    renderStep({
      uploadPhase: "importing",
      progressView: progressView({
        phase: "importing",
        layers: [
          {
            key: "roads",
            displayName: "כבישים",
            rowCountEstimate: 3,
            importedRows: 1,
          },
        ],
        runStatus: "running",
      }),
      onCancelAction,
    });

    expect(
      screen.getByRole("region", { name: copy.upload.overallProgress }),
    ).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("keeps upload disabled until a supported file is ready", () => {
    const onSubmitAction = vi.fn();
    renderStep({ canSubmit: false, onSubmitAction });
    const button = screen.getByRole("button", {
      name: copy.upload.uploadFiles,
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onSubmitAction).not.toHaveBeenCalled();
  });

  it("keeps the file list and upload button after files are chosen", () => {
    const files = createUploadBatchItems([
      new File(["a,b"], "cities.csv", { type: "text/csv" }),
    ]);
    renderStep({
      files,
      catalogId: "CAT-TEST-1",
      canSubmit: true,
    });

    expect(screen.getByTestId("upload-dropzone")).toBeInTheDocument();
    expect(screen.getByText("cities.csv")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.uploadFiles }),
    ).toBeEnabled();
  });

  it("shows start over after an inspect failure", () => {
    const onStartOverAction = vi.fn();
    renderStep({
      uploadErrorKind: "inspect",
      onStartOverAction,
    });

    fireEvent.click(
      screen.getByRole("button", { name: copy.upload.startOver }),
    );
    expect(onStartOverAction).toHaveBeenCalledOnce();
  });
});
