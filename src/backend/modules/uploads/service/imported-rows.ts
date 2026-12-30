import "server-only";

import * as repo from "../repository";

export function layerKeyFromStage(stage: string | null): string | null {
  if (!stage) {
    return null;
  }
  const separator = stage.indexOf(":");
  if (separator < 0) {
    return null;
  }
  const key = stage.slice(separator + 1).trim();
  return key.length > 0 ? key : null;
}

export async function importedRowsForStage(
  uploadId: string,
  stage: string | null,
): Promise<number | null> {
  const key = layerKeyFromStage(stage);
  if (!key) {
    return null;
  }
  const layers = await repo.listLayers(uploadId);
  const match = layers.find((layer) => layer.sourceLayerKey === key);
  return typeof match?.importedRows === "number" ? match.importedRows : null;
}
