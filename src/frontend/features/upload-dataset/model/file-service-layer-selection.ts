import type {
  FileServiceItem,
  FileServiceLayerChoice,
  FileServiceUploadUnit,
} from "./types";

/** Layer names repeat across files, so a choice is keyed by file + layer. */
export function layerChoiceKey(fileId: string, layerName: string): string {
  return JSON.stringify([fileId, layerName]);
}

export function toggleLayerChoice(
  selected: ReadonlySet<string>,
  key: string,
): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}

/** Selected layers in the order the metadata lists them. */
export function selectedLayerChoices(
  items: readonly FileServiceItem[],
  selected: ReadonlySet<string>,
): FileServiceLayerChoice[] {
  return items.flatMap((item) =>
    item.files.flatMap((file) =>
      file.layers
        .filter((layer) =>
          selected.has(layerChoiceKey(file.file_id, layer.layer_name)),
        )
        .map((layer) => ({
          fileId: file.file_id,
          layerName: layer.layer_name,
          groupId: layer.group_id,
          fileFeaturesCount: file.file_features_count ?? 0,
          label: `${file.file_name ?? file.file_id} / ${layer.layer_name}`,
        })),
    ),
  );
}

/**
 * The Datasets the choices become, in the order the server returns its
 * uploads: one per layer, or one per group id when the layers are united.
 */
export function planUploadUnits(
  layers: readonly FileServiceLayerChoice[],
  uniteLayers: boolean,
): FileServiceUploadUnit[] {
  if (!uniteLayers) {
    return layers.map((layer) => ({ label: layer.label, layers: [layer] }));
  }
  const groups = new Map<number, FileServiceLayerChoice[]>();
  for (const layer of layers) {
    groups.set(layer.groupId, [...(groups.get(layer.groupId) ?? []), layer]);
  }
  return [...groups.values()].map((group) => ({
    label: [...new Set(group.map((layer) => layer.layerName))].join(","),
    layers: group,
  }));
}
