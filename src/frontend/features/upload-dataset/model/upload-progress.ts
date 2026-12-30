import type {
  UploadBusyPhase,
  UploadByteProgress,
  UploadErrorKind,
  UploadResumeLayer,
} from "./wizard";

export type UploadProgressLayer = {
  key: string;
  displayName: string;
  rowCountEstimate: number | null;
  importedRows: number | null;
};

export type UploadProgressInput = {
  phase: UploadBusyPhase;
  errorKind: UploadErrorKind;
  uploadProgress: UploadByteProgress | null;
  inspectProgress: UploadByteProgress | null;
  uploadStartedAtMs: number | null;
  runStartedAtMs: number | null;
  nowMs: number;
  layers: UploadProgressLayer[];
  stage: string | null;
  runStatus: string;
  errorMessage: string | null;
  measuredLoaded?: number | null;
  measuredTotal?: number | null;
  measuredUnit?: string | null;
};

export type UnifiedUploadProgressView = {
  title: string;
  detail: string;
  fill: number;
  counterLabel: string | null;
  elapsedLabel: string | null;
  remainingLabel: string | null;
  layersLabel: string | null;
  statusMessage: string | null;
  errorMessage: string | null;
  isFailed: boolean;
};

export function progressLayersFromResume(
  layers: UploadResumeLayer[],
): UploadProgressLayer[] {
  return layers
    .filter((layer) => layer.selected)
    .map((layer) => ({
      key: layer.key,
      displayName: layer.display_name,
      rowCountEstimate: null,
      importedRows: layer.imported_rows ?? null,
    }));
}

export function mergeLiveImportedRows(
  layers: UploadProgressLayer[],
  live: Record<string, number>,
): UploadProgressLayer[] {
  return layers.map((layer) => {
    const count = live[layer.key];
    if (typeof count !== "number") {
      return layer;
    }
    return { ...layer, importedRows: count };
  });
}

export function parseRunStartedAt(
  startedAt: string | null | undefined,
): number | null {
  if (!startedAt) {
    return null;
  }
  const parsed = Date.parse(startedAt);
  return Number.isNaN(parsed) ? null : parsed;
}

export function layerKeyFromStage(stage: string | null): string | null {
  if (!stage) {
    return null;
  }
  const separator = stage.indexOf(":");
  if (separator < 0) {
    return null;
  }
  const layerKey = stage.slice(separator + 1).trim();
  return layerKey.length > 0 ? layerKey : null;
}
