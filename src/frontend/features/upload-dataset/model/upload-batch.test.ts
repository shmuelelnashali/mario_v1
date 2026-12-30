import { describe, expect, it } from "vitest";

import {
  createUploadBatchItems,
  parseUploadIdsParam,
  uploadIdsParam,
} from "./upload-batch";

describe("upload batch helpers", () => {
  it("marks mixed supported files as selected and rejects an unknown extension", () => {
    const items = createUploadBatchItems([
      new File(["a"], "cities.csv", { type: "text/csv" }),
      new File(["b"], "roads.shp"),
      new File(["c"], "photo.png"),
    ]);

    expect(items.map((item) => item.supported)).toEqual([true, true, false]);
    expect(items.map((item) => item.selected)).toEqual([true, true, false]);
    expect(items[0]?.extensionLabel).toBe("CSV");
    expect(items[1]?.extensionLabel).toBe("SHP");
  });

  it("round-trips upload ids from the URL", () => {
    expect(parseUploadIdsParam("UPL-1, UPL-2")).toEqual(["UPL-1", "UPL-2"]);
    expect(parseUploadIdsParam(null)).toEqual([]);
    expect(
      uploadIdsParam([
        {
          id: "1",
          file: null,
          name: "a.csv",
          sizeBytes: 1,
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
      ]),
    ).toBe("UPL-1");
  });
});
