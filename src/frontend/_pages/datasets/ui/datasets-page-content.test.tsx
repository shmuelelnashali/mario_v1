import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stubVirtualViewport } from "../../../../../tests/helpers/virtual-viewport";

import type { IngestionUploadBatchListResponse } from "@/entities/upload-batch";
import { copy } from "@/shared/copy";

import { DatasetsPageContent } from "./datasets-page-content";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

vi.mock("@/features/delete-upload-batch", () => ({
  DeleteUploadBatchButton: () => <button type="button">delete</button>,
}));

const oneFile: IngestionUploadBatchListResponse = {
  items: [
    {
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
    },
  ],
  page: 1,
  page_size: 10,
  total: 1,
};

const manyFiles: IngestionUploadBatchListResponse = {
  ...oneFile,
  items: [
    {
      batch_id: "BAT-2",
      name: "roads.csv (2)",
      uploaded_by: "USR-1",
      uploader_display_name: "Ada",
      created_at: "2026-01-15T10:00:00.000Z",
      catalog_id: "CAT-1",
      catalog_name: "Roads",
      file_count: 2,
      file_names: ["roads.csv", "cities.csv"],
      status: "completed",
      dataset_ids: ["DST-1", "DST-2"],
      approved_count: 3,
      in_progress_count: 1,
    },
  ],
};

describe("DatasetsPageContent", () => {
  beforeEach(() => {
    stubVirtualViewport();
  });

  afterEach(() => {
    cleanup();
    replace.mockReset();
    vi.restoreAllMocks();
  });

  it("shows the file name on a one-file row and hides the approval circle", () => {
    render(<DatasetsPageContent catalogs={[]} data={oneFile} params={{}} />);

    expect(screen.getAllByText("roads.csv").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("img", { name: copy.datasets.approvalProgress }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.datasets.open }),
    ).toHaveAttribute("href", "/datasets/DST-1");
  });

  it("shows the file count and approval circle on a multi-file row", () => {
    render(<DatasetsPageContent catalogs={[]} data={manyFiles} params={{}} />);

    expect(screen.getByText("2")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: copy.datasets.approvalProgress }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.datasets.open }),
    ).toBeInTheDocument();
  });

  it("changes scope and page size through the filter bar", () => {
    render(<DatasetsPageContent catalogs={[]} data={oneFile} params={{}} />);

    fireEvent.change(screen.getByLabelText(copy.datasets.filters.scope), {
      target: { value: "all" },
    });
    expect(replace).toHaveBeenCalledWith("/datasets?scope=all&page_size=10");

    fireEvent.change(screen.getByLabelText(copy.datasets.filters.pageSize), {
      target: { value: "20" },
    });
    expect(replace).toHaveBeenCalledWith("/datasets?scope=mine&page_size=20");
  });
});
