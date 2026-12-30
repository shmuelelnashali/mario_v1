export type UploadByteProgress = {
  loaded: number;
  total: number;
};

export function uploadPercent(progress: UploadByteProgress): number {
  if (progress.total <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((progress.loaded / progress.total) * 100));
}

export function formatUploadBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatUploadProgress(progress: UploadByteProgress): string {
  return `${formatUploadBytes(progress.loaded)} / ${formatUploadBytes(progress.total)}`;
}
