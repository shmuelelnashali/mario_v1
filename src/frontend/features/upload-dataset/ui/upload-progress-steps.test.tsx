import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import { buildUnifiedUploadProgress } from "../model/build-unified-upload-progress";
import { UploadProgressSteps } from "./upload-progress-steps";

const roads = {
  key: "roads",
  displayName: "כבישים",
  rowCountEstimate: 3,
  importedRows: 9,
};

describe("UploadProgressSteps", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows one bar, status copy, and a numeric counter without percent", () => {
    const view = buildUnifiedUploadProgress({
      phase: "importing",
      errorKind: null,
      uploadProgress: null,
      inspectProgress: null,
      uploadStartedAtMs: null,
      runStartedAtMs: null,
      nowMs: 0,
      layers: [roads],
      stage: "copying_raw:roads",
      runStatus: "running",
      errorMessage: null,
      measuredLoaded: 9,
      measuredTotal: 90,
      measuredUnit: "rows",
    });
    render(<UploadProgressSteps view={view} />);

    expect(screen.getByText(view.title)).toBeInTheDocument();
    expect(screen.getByText(view.detail)).toBeInTheDocument();
    expect(
      screen.queryByText(new RegExp(copy.upload.stepCreateTables)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(new RegExp(copy.upload.stepsComplete)),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(
      screen.getByText(`9 / 90 ${copy.upload.measuredRows}`),
    ).toBeInTheDocument();

    const bar = screen.getByRole("progressbar", { name: view.title });
    expect(bar).toHaveAttribute("aria-valuenow");
    expect(Number(bar.getAttribute("aria-valuenow"))).toBeGreaterThan(0);
    expect(Number(bar.getAttribute("aria-valuenow"))).toBeLessThan(100);
  });

  it("keeps meta slots mounted while upload labels are empty", () => {
    const view = buildUnifiedUploadProgress({
      phase: "uploading",
      errorKind: null,
      uploadProgress: { loaded: 10, total: 100 },
      inspectProgress: null,
      uploadStartedAtMs: 0,
      runStartedAtMs: null,
      nowMs: 500,
      layers: [],
      stage: null,
      runStatus: "running",
      errorMessage: null,
    });
    render(<UploadProgressSteps view={view} />);

    expect(view.layersLabel).toBeNull();
    expect(view.remainingLabel).toBeNull();
    expect(view.statusMessage).toBeNull();
    const layers = screen.getByTestId("progress-layers");
    expect(layers.parentElement).toHaveClass(
      "grid-rows-[1.25rem_1.25rem_1.25rem_1.25rem]",
    );
    for (const slot of [
      "progress-layers",
      "progress-remaining",
      "progress-status",
    ]) {
      const row = screen.getByTestId(slot);
      expect(row).toBeEmptyDOMElement();
      expect(row).toHaveClass("shrink-0", "overflow-hidden");
    }
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });

  it("marks failure with an alert and keeps a single progress bar", () => {
    const view = buildUnifiedUploadProgress({
      phase: "idle",
      errorKind: "import",
      uploadProgress: null,
      inspectProgress: null,
      uploadStartedAtMs: null,
      runStartedAtMs: null,
      nowMs: 0,
      layers: [roads],
      stage: "indexing:roads",
      runStatus: "failed",
      errorMessage: "index failed",
    });
    render(<UploadProgressSteps view={view} />);

    expect(screen.getByRole("alert")).toHaveTextContent("index failed");
    expect(screen.getByText(copy.upload.failed)).toBeInTheDocument();
    expect(
      screen.getAllByRole("progressbar", { name: copy.upload.failed }),
    ).toHaveLength(1);
  });
});
