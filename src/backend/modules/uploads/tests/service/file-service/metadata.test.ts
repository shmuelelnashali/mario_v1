import { describe, expect, it, vi } from "vitest";

import {
  buildUploadResponse,
  fetchMetadata,
} from "../../../service/file-service/metadata";
import type {
  FileServiceClient,
  FileServiceFileInfo,
  FileServiceLayerInfo,
} from "../../../service/file-service/types";

function layer(name: string, keys: string[]): FileServiceLayerInfo {
  return {
    name,
    fields: keys.map((key) => ({ alias: key, key })),
    spatialReference: {
      epsg: 4326,
      wkt: "W",
      isGuessed: false,
      name: "WGS 84",
    },
    geometryType: "Point",
  };
}

function file(
  fileId: string,
  itemId: string,
  layers: FileServiceLayerInfo[],
): FileServiceFileInfo {
  return {
    file_id: fileId,
    item_id: itemId,
    file_name: `${fileId}.gdb`,
    file_path: `/data/${fileId}`,
    file_md5: `md5-${fileId}`,
    extension: "gdb",
    record_collection_time: "2024-01-01T00:00:00Z",
    create_date: null,
    last_modified_date: null,
    file_features_count: 5,
    layer: layers,
  };
}

function client(
  countFor: (payload: Record<string, unknown>) => number = () => 1,
): FileServiceClient {
  return {
    getFiles: vi.fn(),
    countEntities: vi.fn((payload: Record<string, unknown>) =>
      Promise.resolve(countFor(payload)),
    ),
    features: vi.fn(),
  };
}

describe("fetchMetadata", () => {
  it("sends the filters as a Mario query", async () => {
    const fake = client();
    vi.mocked(fake.getFiles).mockResolvedValue([]);
    await fetchMetadata(fake, { item_id: ["ITEM-1"] });
    expect(fake.getFiles).toHaveBeenCalledWith({ item_id: ["ITEM-1"] });
  });
});

describe("buildUploadResponse", () => {
  const files = [
    file("A", "ITEM-1", [
      layer("poles", ["id", "name"]),
      layer("roads", ["id", "lanes"]),
    ]),
    file("B", "ITEM-2", [layer("poles", ["name", "id"])]),
    file("C", "ITEM-1", [layer("cables", ["id", "lanes"])]),
  ];

  it("groups files by item and layers by their field-key set", async () => {
    const response = await buildUploadResponse(client(), files);

    expect(response.success).toBe(true);
    expect(response.layers.map((item) => item.item_id)).toEqual([
      "ITEM-1",
      "ITEM-2",
    ]);
    expect(response.layers[0]?.files.map((entry) => entry.file_id)).toEqual([
      "A",
      "C",
    ]);
    const groups = response.layers.flatMap((item) =>
      item.files.flatMap((entry) =>
        entry.layers.map((l) => [entry.file_id, l.layer_name, l.group_id]),
      ),
    );
    expect(groups).toEqual([
      ["A", "poles", 1],
      ["A", "roads", 2],
      ["C", "cables", 2],
      ["B", "poles", 1],
    ]);
  });

  it("counts each file and layer on its own", async () => {
    const fake = client((payload) =>
      JSON.stringify(payload).includes('"A"') ? 7 : 3,
    );
    const response = await buildUploadResponse(fake, files);

    expect(fake.countEntities).toHaveBeenCalledTimes(4);
    expect(fake.countEntities).toHaveBeenCalledWith({
      item_id: ["ITEM-1"],
      file_id: ["A"],
      layer_name: ["poles"],
    });
    const first = response.layers[0]?.files[0];
    expect(first?.layers[0]).toEqual({
      layer_name: "poles",
      layer_features_count: 7,
      spatial_reference_name: "WGS 84",
      geometry_type: "Point",
      exist_layer: null,
      group_id: 1,
    });
    expect(first?.file_features_count).toBe(5);
  });

  it("runs at most eight counts at the same time", async () => {
    let active = 0;
    let peak = 0;
    const many = Array.from({ length: 20 }, (_, index) =>
      file(`F${index}`, "ITEM-1", [layer("poles", ["id"])]),
    );
    const fake = client();
    vi.mocked(fake.countEntities).mockImplementation(async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return 1;
    });

    await buildUploadResponse(fake, many);

    expect(fake.countEntities).toHaveBeenCalledTimes(20);
    expect(peak).toBe(8);
  });

  it("reports a layer without spatial reference or geometry type as null", async () => {
    const bare: FileServiceLayerInfo = {
      name: "table",
      fields: [],
      spatialReference: null,
      geometryType: null,
    };
    const response = await buildUploadResponse(client(), [
      file("A", "ITEM-1", [bare]),
    ]);
    expect(response.layers[0]?.files[0]?.layers[0]).toMatchObject({
      spatial_reference_name: null,
      geometry_type: null,
    });
  });

  it("returns no items when there are no files", async () => {
    await expect(buildUploadResponse(client(), [])).resolves.toEqual({
      success: true,
      layers: [],
    });
  });
});
