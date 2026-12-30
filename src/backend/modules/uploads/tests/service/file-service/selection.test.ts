import { describe, expect, it } from "vitest";

import type { FileServiceLayerChoice } from "../../../schemas";
import {
  MIXED_TARGET_LAYER_MESSAGE,
  NO_LAYER_SELECTED_MESSAGE,
  selectUploadUnits,
} from "../../../service/file-service/selection";

function layer(
  overrides: Partial<FileServiceLayerChoice>,
): FileServiceLayerChoice {
  return {
    file_id: "FILE-1",
    layer_name: "poles",
    to_upload: true,
    group_id: 1,
    file_features_count: 10,
    ...overrides,
  };
}

const layers = [
  layer({ file_id: "A", layer_name: "poles", group_id: 1 }),
  layer({ file_id: "B", layer_name: "poles", group_id: 1 }),
  layer({ file_id: "A", layer_name: "roads", group_id: 2 }),
  layer({ file_id: "A", layer_name: "skipped", group_id: 2, to_upload: false }),
];

describe("selectUploadUnits", () => {
  it("makes one unit per chosen layer without uniting", () => {
    const units = selectUploadUnits({
      layers,
      uniteLayers: false,
      queryFields: { item_id: ["ITEM-1"] },
    });
    expect(units.map((unit) => unit.name)).toEqual(["poles", "poles", "roads"]);
    expect(units[0]?.fields).toEqual({
      item_id: ["ITEM-1"],
      layer_name: ["poles"],
      file_id: ["A"],
    });
  });

  it("unites the chosen layers of one group", () => {
    const units = selectUploadUnits({
      layers,
      uniteLayers: true,
      queryFields: {},
    });
    expect(units).toHaveLength(2);
    expect(units[0]).toMatchObject({
      name: "poles",
      fileFeaturesCount: 20,
      fields: { layer_name: ["poles"], file_id: ["A", "B"] },
    });
    expect(units[1]?.name).toBe("roads");
  });

  it("joins the layer names of a united group with commas", () => {
    const [unit] = selectUploadUnits({
      layers: [
        layer({ layer_name: "poles" }),
        layer({ layer_name: "cables", file_id: "B" }),
      ],
      uniteLayers: true,
      queryFields: {},
    });
    expect(unit?.name).toBe("poles,cables");
    expect(unit?.fields.layer_name).toEqual(["poles", "cables"]);
  });

  it("rejects a group with more than one target layer", () => {
    expect(() =>
      selectUploadUnits({
        layers: [
          layer({ upload_database_layer: "t1" }),
          layer({ file_id: "B", upload_database_layer: "t2" }),
        ],
        uniteLayers: true,
        queryFields: {},
      }),
    ).toThrow(MIXED_TARGET_LAYER_MESSAGE);
  });

  it("accepts a group whose layers share a target layer", () => {
    expect(
      selectUploadUnits({
        layers: [
          layer({ upload_database_layer: "t1" }),
          layer({ file_id: "B", upload_database_layer: "t1" }),
        ],
        uniteLayers: true,
        queryFields: {},
      }),
    ).toHaveLength(1);
  });

  it("does not compare target layers when layers are not united", () => {
    expect(
      selectUploadUnits({
        layers: [
          layer({ upload_database_layer: "t1" }),
          layer({ file_id: "B", upload_database_layer: "t2" }),
        ],
        uniteLayers: false,
        queryFields: {},
      }),
    ).toHaveLength(2);
  });

  it("requires at least one layer marked to upload", () => {
    expect(() =>
      selectUploadUnits({
        layers: [layer({ to_upload: false })],
        uniteLayers: false,
        queryFields: {},
      }),
    ).toThrow(NO_LAYER_SELECTED_MESSAGE);
  });
});
