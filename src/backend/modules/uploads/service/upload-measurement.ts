import "server-only";

export type UploadMeasurement = {
  loaded: number;
  total: number;
};

const measurements = new Map<string, UploadMeasurement>();

export function setUploadMeasurement(
  uploadId: string,
  measurement: UploadMeasurement,
): void {
  if (measurement.total <= 0) {
    return;
  }
  measurements.set(uploadId, {
    loaded: Math.max(0, Math.min(measurement.loaded, measurement.total)),
    total: measurement.total,
  });
}

export function readUploadMeasurement(
  uploadId: string,
): UploadMeasurement | null {
  return measurements.get(uploadId) ?? null;
}

export function clearUploadMeasurement(uploadId: string): void {
  measurements.delete(uploadId);
}
