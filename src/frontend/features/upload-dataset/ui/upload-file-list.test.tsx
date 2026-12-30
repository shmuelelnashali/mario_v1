import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { createUploadBatchItems } from "../model/upload-batch";
import { UploadFileList } from "./upload-file-list";

describe("UploadFileList", () => {
  afterEach(() => {
    cleanup();
  });

  it("lists name, size, and extension and removes a file", async () => {
    const user = userEvent.setup();
    const onRemoveAction = vi.fn();
    const files = createUploadBatchItems([
      new File(["abcd"], "cities.csv", { type: "text/csv" }),
    ]);
    render(<UploadFileList files={files} onRemoveAction={onRemoveAction} />);

    expect(screen.getByText("cities.csv")).toBeInTheDocument();
    expect(screen.getByText(/4 B/)).toBeInTheDocument();
    expect(screen.getByText(/CSV/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: `${copy.upload.removeFile}: cities.csv`,
      }),
    );
    expect(onRemoveAction).toHaveBeenCalledWith(files[0]?.id);
  });

  it("removes one file from a list of several", async () => {
    const user = userEvent.setup();
    const onRemoveAction = vi.fn();
    const files = createUploadBatchItems([
      new File(["abcd"], "cities.csv", { type: "text/csv" }),
      new File(["shp"], "roads.shp"),
    ]);
    render(<UploadFileList files={files} onRemoveAction={onRemoveAction} />);

    await user.click(
      screen.getByRole("button", {
        name: `${copy.upload.removeFile}: cities.csv`,
      }),
    );
    expect(onRemoveAction).toHaveBeenCalledWith(files[0]?.id);
    expect(
      screen.getByRole("button", {
        name: `${copy.upload.removeFile}: roads.shp`,
      }),
    ).toBeInTheDocument();
  });

  it("renders nothing when the list is empty", () => {
    const { container } = render(<UploadFileList files={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
