import type { MockFileEntry, MockLayerEntry } from "./types";

/** A file as `/getFiles` reports it, with the given layers. */
export function describeFile(file: MockFileEntry, layers: MockLayerEntry[]) {
  const { layers: unused, ...metadata } = file;
  void unused;
  const featureCount = layers.reduce(
    (sum, layer) => sum + layer.entity_count,
    0,
  );
  const spatialReferences = layers.map((layer) => layer.spatialReference.name);
  return {
    ...metadata,
    file_feturecount: featureCount,
    layer_name: layers.map((layer) => layer.name),
    layer_fields: [
      ...new Set(layers.flatMap((layer) => layer.fields.map((f) => f.key))),
    ],
    geometry_type: [...new Set(layers.map((layer) => layer.geometryType))],
    spatial_reference_name: [...new Set(spatialReferences)],
    layer: layers.map((layer) => ({
      name: layer.name,
      fields: layer.fields,
      spatialReference: layer.spatialReference,
      geometryType: layer.geometryType,
    })),
  };
}

/**
 * The JSON members every feature of a layer shares, without the braces, so a
 * stored feature line can be completed by splicing this in front of it.
 */
export function featurePrefix(
  file: MockFileEntry,
  layer: MockLayerEntry,
): string {
  const { layers: unused, ...metadata } = file;
  void unused;
  const members = {
    layer_name: layer.name,
    geometry_type: layer.geometryType,
    ...metadata,
  };
  return JSON.stringify(members).slice(1, -1);
}
