import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../repository", () => ({
  listLayers: vi.fn(),
}));

import * as repo from "../../repository";
import {
  importedRowsForStage,
  layerKeyFromStage,
} from "../../service/imported-rows";

const listLayers = vi.mocked(repo.listLayers);

describe("importedRowsForStage", () => {
  beforeEach(() => {
    listLayers.mockReset();
  });

  it("reads the layer key after the stage separator", () => {
    expect(layerKeyFromStage("indexing:roads")).toBe("roads");
    expect(layerKeyFromStage("cleanup")).toBeNull();
    expect(layerKeyFromStage(null)).toBeNull();
  });

  it("returns the stored count and ignores a missing one", async () => {
    listLayers.mockResolvedValue([
      { sourceLayerKey: "roads", importedRows: 0 },
      { sourceLayerKey: "parks", importedRows: null },
    ] as Awaited<ReturnType<typeof repo.listLayers>>);

    expect(await importedRowsForStage("UPL-1", "copying_raw:roads")).toBe(0);
    expect(await importedRowsForStage("UPL-1", "indexing:parks")).toBeNull();
    expect(await importedRowsForStage("UPL-1", "cleanup")).toBeNull();
  });
});
