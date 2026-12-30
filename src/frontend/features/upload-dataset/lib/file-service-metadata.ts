import { copy } from "@/shared/copy";

import type { FileServiceFile, FileServiceLayer } from "../model/types";

const COUNT_FORMAT = new Intl.NumberFormat("he-IL");
const DATE_FORMAT = new Intl.DateTimeFormat("he-IL", { dateStyle: "short" });

function geometryTypeLabel(geometryType: string): string {
  const labels: Record<string, string> = copy.standard.editor.geometryTypes;
  return labels[geometryType.toLowerCase()] ?? geometryType;
}

function dateLabel(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : DATE_FORMAT.format(date);
}

/** Feature count, geometry type and spatial reference; empty when unknown. */
export function layerMetadataParts(layer: FileServiceLayer): string[] {
  const parts = [
    `${COUNT_FORMAT.format(layer.layer_features_count)} ${copy.upload.apiEntities}`,
  ];
  if (layer.geometry_type) {
    parts.push(geometryTypeLabel(layer.geometry_type));
  }
  if (layer.spatial_reference_name) {
    parts.push(
      `${copy.upload.apiSpatialReference} ${layer.spatial_reference_name}`,
    );
  }
  return parts;
}

/** Extension, feature count and last update; empty when the service sent none. */
export function fileMetadataParts(file: FileServiceFile): string[] {
  const parts: string[] = [];
  if (file.extension) {
    parts.push(file.extension.toUpperCase());
  }
  if (file.file_features_count !== null) {
    parts.push(
      `${COUNT_FORMAT.format(file.file_features_count)} ${copy.upload.apiEntities}`,
    );
  }
  const updated = file.last_modified_date
    ? dateLabel(file.last_modified_date)
    : null;
  if (updated) {
    parts.push(`${copy.upload.apiUpdatedAt} ${updated}`);
  }
  return parts;
}
