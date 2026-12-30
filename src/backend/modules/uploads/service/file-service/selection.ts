import "server-only";

import { ValidationError } from "@/core/errors";

import type { FileServiceLayerChoice } from "../../schemas";
import type { QueryFields } from "./types";

export const MIXED_TARGET_LAYER_MESSAGE =
  "Cannot upload more than one target layer in one group";
export const NO_LAYER_SELECTED_MESSAGE = "Select at least one layer to upload";

/** Layers fetched and uploaded together as one Dataset. */
export type UploadUnit = {
  layers: FileServiceLayerChoice[];
  /** Search fields for the unit's feature fetch. */
  fields: QueryFields;
  /** Layer names joined with a comma. */
  name: string;
  /** Sum of the files' feature counts, as the metadata reported them. */
  fileFeaturesCount: number;
};

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function groupLayers(
  layers: readonly FileServiceLayerChoice[],
  uniteLayers: boolean,
): FileServiceLayerChoice[][] {
  if (!uniteLayers) {
    return layers.map((layer) => [layer]);
  }
  const groups = new Map<number, FileServiceLayerChoice[]>();
  for (const layer of layers) {
    groups.set(layer.group_id, [...(groups.get(layer.group_id) ?? []), layer]);
  }
  return [...groups.values()];
}

function assertSingleTargetLayer(group: readonly FileServiceLayerChoice[]) {
  const targets = new Set(group.map((layer) => layer.upload_database_layer));
  if (targets.size > 1) {
    throw new ValidationError(MIXED_TARGET_LAYER_MESSAGE);
  }
}

/**
 * Keeps the layers marked `to_upload`, then splits them into units: one per
 * layer, or one per group id when the layers are united.
 */
export function selectUploadUnits(input: {
  layers: readonly FileServiceLayerChoice[];
  uniteLayers: boolean;
  queryFields: QueryFields;
}): UploadUnit[] {
  const chosen = input.layers.filter((layer) => layer.to_upload);
  if (chosen.length === 0) {
    throw new ValidationError(NO_LAYER_SELECTED_MESSAGE);
  }
  return groupLayers(chosen, input.uniteLayers).map((group) => {
    assertSingleTargetLayer(group);
    const layerNames = unique(group.map((layer) => layer.layer_name));
    return {
      layers: group,
      fields: {
        ...input.queryFields,
        layer_name: layerNames,
        file_id: unique(group.map((layer) => layer.file_id)),
      },
      name: layerNames.join(","),
      fileFeaturesCount: group.reduce(
        (total, layer) => total + layer.file_features_count,
        0,
      ),
    };
  });
}
