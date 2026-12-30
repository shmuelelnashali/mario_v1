import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { DeleteUploadBatchButton } from "./delete-upload-batch-button";

const refresh = vi.fn();
const deleteUploadBatch = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("../api/delete-upload-batch", () => ({
  deleteUploadBatch: (batchId: string) =>
    deleteUploadBatch(batchId) as Promise<void>,
}));

describe("DeleteUploadBatchButton", () => {
  afterEach(() => {
    cleanup();
    refresh.mockReset();
    deleteUploadBatch.mockReset();
  });

  it("warns that every file in the upload will be deleted", () => {
    render(<DeleteUploadBatchButton batchId="BAT-1" />);

    fireEvent.click(screen.getByRole("button", { name: copy.datasets.delete }));

    expect(
      screen.getByText(copy.datasets.deleteBatchConfirm),
    ).toBeInTheDocument();
  });

  it("deletes the batch after confirmation", async () => {
    deleteUploadBatch.mockResolvedValue(undefined);
    render(<DeleteUploadBatchButton batchId="BAT-1" />);

    fireEvent.click(screen.getByRole("button", { name: copy.datasets.delete }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: copy.common.delete,
      }),
    );

    await waitFor(() => {
      expect(refresh).toHaveBeenCalledOnce();
    });
    expect(deleteUploadBatch).toHaveBeenCalledWith("BAT-1");
  });
});
