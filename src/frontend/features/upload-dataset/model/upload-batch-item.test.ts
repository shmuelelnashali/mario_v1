import { describe, expect, it, vi } from "vitest";

import type * as InspectModule from "./inspect-uploaded-file";
import { uploadBatchItem } from "./upload-batch-item";
import { createUploadBatchItems } from "./upload-batch";

const uploadAndInspectFile = vi.fn();

vi.mock("./inspect-uploaded-file", async (importOriginal) => {
  const actual = await importOriginal<typeof InspectModule>();
  return {
    ...actual,
    uploadAndInspectFile: ((
      ...args: Parameters<typeof actual.uploadAndInspectFile>
    ) =>
      uploadAndInspectFile(...args) as ReturnType<
        typeof actual.uploadAndInspectFile
      >) as typeof actual.uploadAndInspectFile,
  };
});

describe("uploadBatchItem", () => {
  it("marks a file inspected after upload", async () => {
    uploadAndInspectFile.mockImplementation(
      (input: { onUploaded: (id: string) => void }) => {
        input.onUploaded("UPL-1");
        return Promise.resolve({ uploadId: "UPL-1" });
      },
    );
    const item = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
    ])[0];
    if (!item) {
      throw new Error("expected a batch item");
    }
    const patches: Array<Partial<typeof item>> = [];

    await uploadBatchItem({
      item,
      batchId: "BAT-1",
      signal: new AbortController().signal,
      patch: (_id, patch) => {
        patches.push(patch);
      },
      onInspecting: vi.fn(),
      onUploaded: vi.fn(),
    });

    expect(patches.at(-1)).toMatchObject({
      uploadId: "UPL-1",
      status: "inspected",
    });
  });
});
