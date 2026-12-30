import { describe, expect, it } from "vitest";

import {
  layerChoiceKey,
  planUploadUnits,
  selectedLayerChoices,
  toggleLayerChoice,
} from "./file-service-layer-selection";
import type { FileServiceItem, FileServiceLayerChoice } from "./types";

function layer(layerName: string, groupId: number) {
  return {
    layer_name: layerName,
    layer_features_count: 5,
    spatial_reference_name: null,
    geometry_type: null,
    exist_layer: null,
    group_id: groupId,
  };
}

function file(
  fileId: string,
  name: string | null,
  layers: ReturnType<typeof layer>[],
) {
  return {
    file_id: fileId,
    file_name: name,
    file_path: null,
    file_md5: null,
    extension: null,
    record_collection_time: null,
    create_date: null,
    last_modified_date: null,
    file_features_count: 7,
    layers,
  };
}

const items: FileServiceItem[] = [
  {
    item_id: "ITEM-1",
    files: [
      file("city", "City", [layer("poles", 1), layer("roads", 2)]),
      file("water", "Water", [layer("poles", 1)]),
    ],
  },
  { item_id: "ITEM-2", files: [file("bare", null, [layer("table", 3)])] },
];

describe("file-service layer selection", () => {
  it("keeps same-named layers of different files apart", () => {
    expect(layerChoiceKey("city", "poles")).not.toBe(
      layerChoiceKey("water", "poles"),
    );
  });

  it("toggles a choice without mutating the current set", () => {
    const empty = new Set<string>();
    const key = layerChoiceKey("city", "poles");
    const once = toggleLayerChoice(empty, key);
    expect(empty.size).toBe(0);
    expect(once.has(key)).toBe(true);
    expect(toggleLayerChoice(once, key).has(key)).toBe(false);
  });

  it("returns the chosen layers in listed order with group, count and label", () => {
    const selected = new Set([
      layerChoiceKey("bare", "table"),
      layerChoiceKey("water", "poles"),
      layerChoiceKey("city", "roads"),
      layerChoiceKey("gone", "x"),
    ]);
    expect(selectedLayerChoices(items, selected)).toEqual([
      {
        fileId: "city",
        layerName: "roads",
        groupId: 2,
        fileFeaturesCount: 7,
        label: "City / roads",
      },
      {
        fileId: "water",
        layerName: "poles",
        groupId: 1,
        fileFeaturesCount: 7,
        label: "Water / poles",
      },
      {
        fileId: "bare",
        layerName: "table",
        groupId: 3,
        fileFeaturesCount: 7,
        label: "bare / table",
      },
    ]);
  });
});

describe("planUploadUnits", () => {
  const choices: FileServiceLayerChoice[] = [
    {
      fileId: "city",
      layerName: "poles",
      groupId: 1,
      fileFeaturesCount: 1,
      label: "City / poles",
    },
    {
      fileId: "city",
      layerName: "roads",
      groupId: 2,
      fileFeaturesCount: 1,
      label: "City / roads",
    },
    {
      fileId: "water",
      layerName: "poles",
      groupId: 1,
      fileFeaturesCount: 1,
      label: "Water / poles",
    },
  ];

  it("makes one unit per layer without uniting", () => {
    expect(planUploadUnits(choices, false).map((unit) => unit.label)).toEqual([
      "City / poles",
      "City / roads",
      "Water / poles",
    ]);
  });

  it("makes one unit per group when uniting, named by the layer names", () => {
    const units = planUploadUnits(choices, true);
    expect(units.map((unit) => unit.label)).toEqual(["poles", "roads"]);
    expect(units[0]?.layers).toHaveLength(2);
  });

  it("joins different layer names of a group with commas", () => {
    const units = planUploadUnits(
      choices
        .filter((choice) => choice.groupId === 1)
        .map((choice, index) => ({
          ...choice,
          layerName: index === 0 ? "poles" : "cables",
        })),
      true,
    );
    expect(units.map((unit) => unit.label)).toEqual(["poles,cables"]);
  });

  it("is empty without choices", () => {
    expect(planUploadUnits([], true)).toEqual([]);
  });
});
