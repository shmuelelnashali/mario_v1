import { describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import { fileMetadataParts, layerMetadataParts } from "./file-service-metadata";

const layer = {
  layer_name: "poles",
  layer_features_count: 1_200_000,
  spatial_reference_name: "WGS 84",
  geometry_type: "point",
  exist_layer: null,
  group_id: 1,
};

const file = {
  file_id: "f",
  file_name: "F",
  file_path: null,
  file_md5: null,
  extension: "gdb",
  record_collection_time: null,
  create_date: null,
  last_modified_date: "2026-11-03T09:30:00Z",
  file_features_count: 3_000,
  layers: [layer],
};

const COUNT = new Intl.NumberFormat("he-IL");

describe("layerMetadataParts", () => {
  it("shows the feature count, the geometry type in Hebrew and the spatial reference", () => {
    expect(layerMetadataParts(layer)).toEqual([
      `${COUNT.format(1_200_000)} ${copy.upload.apiEntities}`,
      copy.standard.editor.geometryTypes.point,
      `${copy.upload.apiSpatialReference} WGS 84`,
    ]);
  });

  it("keeps an unknown geometry type as sent", () => {
    expect(
      layerMetadataParts({
        ...layer,
        spatial_reference_name: null,
        geometry_type: "tin",
      }),
    ).toEqual([`${COUNT.format(1_200_000)} ${copy.upload.apiEntities}`, "tin"]);
  });

  it("shows only the count when nothing else is known", () => {
    expect(
      layerMetadataParts({
        ...layer,
        spatial_reference_name: null,
        geometry_type: null,
      }),
    ).toEqual([`${COUNT.format(1_200_000)} ${copy.upload.apiEntities}`]);
  });
});

describe("fileMetadataParts", () => {
  it("shows the extension, the feature count and the update date", () => {
    const parts = fileMetadataParts(file);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("GDB");
    expect(parts[1]).toBe(`${COUNT.format(3_000)} ${copy.upload.apiEntities}`);
    expect(parts[2]).toContain(copy.upload.apiUpdatedAt);
  });

  it("skips an invalid date", () => {
    expect(
      fileMetadataParts({ ...file, last_modified_date: "not a date" }),
    ).toHaveLength(2);
  });

  it("is empty when there is no metadata", () => {
    expect(
      fileMetadataParts({
        ...file,
        extension: null,
        file_features_count: null,
        last_modified_date: null,
      }),
    ).toEqual([]);
  });
});
