import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { OpenUploadBatchButton } from "./open-upload-batch-button";

const fetchUploadBatch = vi.fn();

vi.mock("@/entities/upload-batch", () => ({
  fetchUploadBatch: (batchId: string) =>
    fetchUploadBatch(batchId) as Promise<unknown>,
}));

const oneFile = {
  batch_id: "BAT-1",
  name: "roads.csv",
  uploaded_by: "USR-1",
  uploader_display_name: "Ada",
  created_at: "2026-01-15T10:00:00.000Z",
  catalog_id: "CAT-1",
  catalog_name: "Roads",
  file_count: 1,
  file_names: ["roads.csv"],
  status: "completed",
  dataset_ids: ["DST-1"],
  approved_count: null,
  in_progress_count: null,
};

const manyFiles = {
  ...oneFile,
  batch_id: "BAT-2",
  name: "roads.csv (2)",
  file_count: 2,
  file_names: ["roads.csv", "cities.csv"],
  dataset_ids: ["DST-1", "DST-2"],
};

describe("OpenUploadBatchButton", () => {
  afterEach(() => {
    cleanup();
    fetchUploadBatch.mockReset();
  });

  it("opens the dataset when the upload has one file", () => {
    render(<OpenUploadBatchButton batch={oneFile} />);

    expect(
      screen.getByRole("link", { name: copy.datasets.open }),
    ).toHaveAttribute("href", "/datasets/DST-1");
  });

  it("asks which file to open when the upload has several", async () => {
    fetchUploadBatch.mockResolvedValue({
      ...manyFiles,
      files: [
        {
          upload_id: "UPL-1",
          original_file_name: "roads.csv",
          status: "completed",
          dataset_id: "DST-1",
        },
        {
          upload_id: "UPL-2",
          original_file_name: "cities.csv",
          status: "completed",
          dataset_id: "DST-2",
        },
      ],
    });
    render(<OpenUploadBatchButton batch={manyFiles} />);

    fireEvent.click(screen.getByRole("button", { name: copy.datasets.open }));

    await waitFor(() => {
      expect(screen.getByText(copy.datasets.chooseFile)).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "roads.csv" })).toHaveAttribute(
      "href",
      "/datasets/DST-1",
    );
    expect(screen.getByRole("link", { name: "cities.csv" })).toHaveAttribute(
      "href",
      "/datasets/DST-2",
    );
  });
});
