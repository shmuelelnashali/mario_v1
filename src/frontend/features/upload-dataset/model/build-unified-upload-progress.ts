import { copy } from "@/shared/copy";

import { formatUploadProgress } from "../lib/upload-progress";
import type { UploadByteProgress } from "../lib/upload-progress";
import type {
  UnifiedUploadProgressView,
  UploadProgressInput,
  UploadProgressLayer,
} from "./upload-progress";

type StatusKind =
  | "upload"
  | "inspect"
  | "read_source"
  | "copy_raw"
  | "index"
  | "seed_work"
  | "register"
  | "cleanup"
  | "done"
  | "failed";

type ImportKind =
  "read_source" | "copy_raw" | "index" | "seed_work" | "register";

const IMPORT_KINDS: readonly ImportKind[] = [
  "read_source",
  "copy_raw",
  "index",
  "seed_work",
  "register",
];

const UPLOAD_WEIGHT = 0.05;
const INSPECT_WEIGHT = 0.05;
const CLEANUP_WEIGHT = 0.05;
const IMPORT_WEIGHT = 1 - UPLOAD_WEIGHT - INSPECT_WEIGHT - CLEANUP_WEIGHT;

const STAGE_TO_IMPORT: Record<string, ImportKind> = {
  reading_source: "read_source",
  creating_tables: "copy_raw",
  copying_raw: "copy_raw",
  importing: "copy_raw",
  indexing: "index",
  seeding_work: "seed_work",
  registering: "register",
};

const TITLE: Record<Exclude<StatusKind, "failed" | "done">, string> = {
  upload: copy.upload.stepUpload,
  inspect: copy.upload.stepInspect,
  read_source: copy.upload.stepReadSource,
  copy_raw: copy.upload.stepCopyRaw,
  index: copy.upload.stepIndex,
  seed_work: copy.upload.stepSeedWork,
  register: copy.upload.stepRegister,
  cleanup: copy.upload.stepCleanup,
};

const DETAIL: Record<Exclude<StatusKind, "failed" | "done">, string> = {
  upload: copy.upload.stepUploadDetail,
  inspect: copy.upload.stepInspectDetail,
  read_source: copy.upload.stepReadSourceDetail,
  copy_raw: copy.upload.stepCopyRawDetail,
  index: copy.upload.stepIndexDetail,
  seed_work: copy.upload.stepSeedWorkDetail,
  register: copy.upload.stepRegisterDetail,
  cleanup: copy.upload.stepCleanupDetail,
};

const MEASURED_LABEL: Record<string, string> = {
  rows: copy.upload.measuredRows,
  bytes: copy.upload.measuredBytes,
  indexes: copy.upload.measuredIndexes,
  tables: copy.upload.measuredTables,
  records: copy.upload.measuredRecords,
};

export function buildUnifiedUploadProgress(
  input: UploadProgressInput,
): UnifiedUploadProgressView {
  const status = resolveStatus(input);
  const fill = clamp01(computeFill(input, status));
  return {
    title: statusTitle(status, input),
    detail: statusDetail(status),
    fill,
    counterLabel: counterLabel(input, status.kind),
    elapsedLabel: elapsedLabel(input),
    remainingLabel: remainingLabel(input),
    layersLabel: layersLabel(input, status),
    statusMessage: status.kind === "done" ? copy.upload.openingDataset : null,
    errorMessage: status.kind === "failed" ? input.errorMessage : null,
    isFailed: status.kind === "failed",
  };
}

type ResolvedStatus = {
  kind: StatusKind;
  layerKey: string | null;
  layerDisplayName: string | null;
  within: number;
};

function resolveStatus(input: UploadProgressInput): ResolvedStatus {
  if (isFailed(input)) {
    return failedStatus(input);
  }
  if (input.phase === "uploading" || input.errorKind === "upload") {
    return {
      kind: "upload",
      layerKey: null,
      layerDisplayName: null,
      within: byteFraction(input.uploadProgress),
    };
  }
  if (input.phase === "inspecting" || input.errorKind === "inspect") {
    return {
      kind: "inspect",
      layerKey: null,
      layerDisplayName: null,
      within: byteFraction(input.inspectProgress),
    };
  }
  if (input.runStatus === "completed" || input.stage === "done") {
    return {
      kind: "done",
      layerKey: null,
      layerDisplayName: null,
      within: 1,
    };
  }
  if (input.stage === "cleanup") {
    return {
      kind: "cleanup",
      layerKey: null,
      layerDisplayName: null,
      within: 1,
    };
  }
  return resolveImportStatus(input);
}

function isFailed(input: UploadProgressInput): boolean {
  if (input.runStatus === "failed") {
    return true;
  }
  return (
    input.errorKind === "upload" ||
    input.errorKind === "inspect" ||
    input.errorKind === "import"
  );
}

function failedStatus(input: UploadProgressInput): ResolvedStatus {
  if (input.errorKind === "upload") {
    return {
      kind: "failed",
      layerKey: null,
      layerDisplayName: null,
      within: byteFraction(input.uploadProgress),
    };
  }
  if (input.errorKind === "inspect") {
    return {
      kind: "failed",
      layerKey: null,
      layerDisplayName: null,
      within: byteFraction(input.inspectProgress),
    };
  }
  const importStatus = resolveImportStatus({
    ...input,
    errorKind: null,
    runStatus: "running",
  });
  return { ...importStatus, kind: "failed" };
}

function resolveImportStatus(input: UploadProgressInput): ResolvedStatus {
  const stage = input.stage;
  if (!stage || stage === "starting" || stage === "failed") {
    return firstImportStatus(input.layers);
  }
  const parts = splitStage(stage);
  if (parts.prefix === "layer_done") {
    return afterLayerDone(input.layers, parts.layerKey);
  }
  const importKind = STAGE_TO_IMPORT[parts.prefix];
  if (!importKind) {
    return firstImportStatus(input.layers);
  }
  const layer = findLayer(input.layers, parts.layerKey);
  return {
    kind: importKind,
    layerKey: layer?.key ?? parts.layerKey,
    layerDisplayName: layer?.displayName ?? parts.layerKey,
    within: measureFraction(input),
  };
}

function firstImportStatus(layers: UploadProgressLayer[]): ResolvedStatus {
  const layer = layers[0] ?? null;
  return {
    kind: "read_source",
    layerKey: layer?.key ?? null,
    layerDisplayName: layer?.displayName ?? null,
    within: 0,
  };
}

function afterLayerDone(
  layers: UploadProgressLayer[],
  layerKey: string | null,
): ResolvedStatus {
  const index = layers.findIndex((layer) => layer.key === layerKey);
  const next = index >= 0 ? layers[index + 1] : undefined;
  if (next) {
    return {
      kind: "read_source",
      layerKey: next.key,
      layerDisplayName: next.displayName,
      within: 0,
    };
  }
  return {
    kind: "cleanup",
    layerKey: null,
    layerDisplayName: null,
    within: 0,
  };
}

function findLayer(
  layers: UploadProgressLayer[],
  key: string | null,
): UploadProgressLayer | null {
  if (!key) {
    return layers[0] ?? null;
  }
  return layers.find((layer) => layer.key === key) ?? null;
}

function splitStage(stage: string): {
  prefix: string;
  layerKey: string | null;
} {
  const separator = stage.indexOf(":");
  if (separator < 0) {
    return { prefix: stage, layerKey: null };
  }
  const layerKey = stage.slice(separator + 1).trim();
  return {
    prefix: stage.slice(0, separator),
    layerKey: layerKey.length > 0 ? layerKey : null,
  };
}

function computeFill(
  input: UploadProgressInput,
  status: ResolvedStatus,
): number {
  if (status.kind === "done") {
    return 1;
  }
  if (status.kind === "upload") {
    return UPLOAD_WEIGHT * status.within;
  }
  if (status.kind === "inspect") {
    return UPLOAD_WEIGHT + INSPECT_WEIGHT * status.within;
  }
  const importBase = UPLOAD_WEIGHT + INSPECT_WEIGHT;
  if (status.kind === "cleanup" || status.kind === "failed") {
    if (status.kind === "cleanup") {
      return importBase + IMPORT_WEIGHT + CLEANUP_WEIGHT * status.within;
    }
    return failedFill(input, status, importBase);
  }
  return importBase + importSegmentFill(input.layers, status);
}

function failedFill(
  input: UploadProgressInput,
  status: ResolvedStatus,
  importBase: number,
): number {
  if (input.errorKind === "upload") {
    return UPLOAD_WEIGHT * status.within;
  }
  if (input.errorKind === "inspect") {
    return UPLOAD_WEIGHT + INSPECT_WEIGHT * status.within;
  }
  const importStatus = resolveImportStatus({
    ...input,
    errorKind: null,
    runStatus: "running",
  });
  return importBase + importSegmentFill(input.layers, importStatus);
}

function importSegmentFill(
  layers: UploadProgressLayer[],
  status: ResolvedStatus,
): number {
  const layerCount = Math.max(layers.length, 1);
  const layerWeight = IMPORT_WEIGHT / layerCount;
  const kindWeight = layerWeight / IMPORT_KINDS.length;
  const layerIndex = Math.max(
    0,
    layers.findIndex((layer) => layer.key === status.layerKey),
  );
  const kindIndex = Math.max(
    0,
    IMPORT_KINDS.indexOf(status.kind as ImportKind),
  );
  const completedLayers = layerIndex * layerWeight;
  const completedKinds = kindIndex * kindWeight;
  return completedLayers + completedKinds + kindWeight * clamp01(status.within);
}

function statusTitle(
  status: ResolvedStatus,
  input: UploadProgressInput,
): string {
  if (status.kind === "failed") {
    return failureTitle(input);
  }
  if (status.kind === "done") {
    return copy.upload.stepCleanup;
  }
  const base = TITLE[status.kind];
  if (status.layerDisplayName && isImportKind(status.kind)) {
    return `${base} · ${status.layerDisplayName}`;
  }
  return base;
}

function statusDetail(status: ResolvedStatus): string {
  if (status.kind === "failed") {
    return "";
  }
  if (status.kind === "done") {
    return DETAIL.cleanup;
  }
  return DETAIL[status.kind];
}

function failureTitle(input: UploadProgressInput): string {
  if (input.errorKind === "upload") {
    return copy.upload.stepUpload;
  }
  if (input.errorKind === "inspect") {
    return copy.upload.stepInspect;
  }
  return copy.upload.failed;
}

function isImportKind(kind: StatusKind): kind is ImportKind {
  return (IMPORT_KINDS as readonly string[]).includes(kind);
}

function counterLabel(
  input: UploadProgressInput,
  kind: StatusKind,
): string | null {
  if (kind === "upload") {
    return byteCounter(input.uploadProgress, copy.upload.uploadedBytes);
  }
  if (kind === "inspect") {
    return byteCounter(input.inspectProgress, copy.upload.measuredBytes);
  }
  if (kind === "failed" && input.errorKind === "upload") {
    return byteCounter(input.uploadProgress, copy.upload.uploadedBytes);
  }
  if (kind === "failed" && input.errorKind === "inspect") {
    return byteCounter(input.inspectProgress, copy.upload.measuredBytes);
  }
  return measuredCounter(input);
}

function byteCounter(
  progress: UploadByteProgress | null | undefined,
  label: string,
): string | null {
  if (!progress || progress.total <= 0) {
    return null;
  }
  return `${formatUploadProgress(progress)} ${label}`;
}

function measuredCounter(input: UploadProgressInput): string | null {
  const loaded = input.measuredLoaded;
  const unit = input.measuredUnit;
  const total = input.measuredTotal;
  if (
    typeof loaded !== "number" ||
    unit === null ||
    unit === undefined ||
    MEASURED_LABEL[unit] === undefined
  ) {
    return null;
  }
  if (typeof total !== "number" || total <= 0) {
    return null;
  }
  if (unit === "tables") {
    return null;
  }
  const unitLabel = MEASURED_LABEL[unit];
  if (unit === "bytes") {
    return `${formatUploadProgress({ loaded, total })} ${unitLabel}`;
  }
  return `${loaded} / ${total} ${unitLabel}`;
}

function measureFraction(input: UploadProgressInput): number {
  const loaded = input.measuredLoaded;
  const total = input.measuredTotal;
  if (
    typeof loaded !== "number" ||
    typeof total !== "number" ||
    total <= 0 ||
    input.measuredUnit === "tables"
  ) {
    return 0;
  }
  return clamp01(loaded / total);
}

function byteFraction(progress: UploadByteProgress | null | undefined): number {
  if (!progress || progress.total <= 0) {
    return 0;
  }
  return clamp01(progress.loaded / progress.total);
}

function layersLabel(
  input: UploadProgressInput,
  status: ResolvedStatus,
): string | null {
  const total = input.layers.length;
  if (total <= 0) {
    return null;
  }
  const completed = completedLayerCount(input.layers, status);
  return `${completed} ${copy.upload.stepsOf} ${total} ${copy.upload.layersComplete}`;
}

function completedLayerCount(
  layers: UploadProgressLayer[],
  status: ResolvedStatus,
): number {
  if (status.kind === "done" || status.kind === "cleanup") {
    return layers.length;
  }
  if (!status.layerKey) {
    return 0;
  }
  const index = layers.findIndex((layer) => layer.key === status.layerKey);
  if (index < 0) {
    return 0;
  }
  if (status.kind === "register" && status.within >= 1) {
    return index + 1;
  }
  return index;
}

function elapsedStartMs(input: UploadProgressInput): number | null {
  if (input.phase === "uploading" || input.phase === "inspecting") {
    return input.uploadStartedAtMs;
  }
  return input.runStartedAtMs ?? input.uploadStartedAtMs;
}

function elapsedLabel(input: UploadProgressInput): string | null {
  const start = elapsedStartMs(input);
  if (start === null) {
    return null;
  }
  const elapsed = input.nowMs - start;
  if (elapsed < 0) {
    return null;
  }
  return `${copy.upload.elapsed}: ${formatDuration(elapsed)}`;
}

function remainingLabel(input: UploadProgressInput): string | null {
  if (input.phase !== "uploading" || !input.uploadProgress) {
    return null;
  }
  const start = input.uploadStartedAtMs;
  if (start === null) {
    return null;
  }
  const elapsed = input.nowMs - start;
  const { loaded, total } = input.uploadProgress;
  if (loaded <= 0 || total <= loaded || elapsed < 1000) {
    return null;
  }
  const remainingMs = ((total - loaded) * elapsed) / loaded;
  return `${copy.upload.remaining}: ${formatDuration(remainingMs)}`;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}
