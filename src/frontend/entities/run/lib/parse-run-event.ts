import type { RunProgressState } from "../model/run-progress";

function readImportedRows(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function readMeasurement(payload: {
  measured_loaded?: unknown;
  measured_total?: unknown;
  measured_unit?: unknown;
}): {
  measuredLoaded: number | null;
  measuredTotal: number | null;
  measuredUnit: string | null;
} {
  const loaded = payload.measured_loaded;
  const total = payload.measured_total;
  const unit = payload.measured_unit;
  if (typeof loaded !== "number" || typeof unit !== "string") {
    return { measuredLoaded: null, measuredTotal: null, measuredUnit: null };
  }
  if (total === undefined || total === null) {
    return { measuredLoaded: loaded, measuredTotal: null, measuredUnit: unit };
  }
  if (typeof total !== "number" || total <= 0) {
    return { measuredLoaded: null, measuredTotal: null, measuredUnit: null };
  }
  return { measuredLoaded: loaded, measuredTotal: total, measuredUnit: unit };
}

export function parseRunEvent(raw: string): RunProgressState | null {
  try {
    const payload = JSON.parse(raw) as {
      status?: string;
      progress?: number;
      stage?: string | null;
      error_message?: string | null;
      imported_rows?: number;
      measured_loaded?: number;
      measured_total?: number;
      measured_unit?: string;
    };
    return {
      status: payload.status ?? "running",
      progress: payload.progress ?? 0,
      stage: payload.stage ?? null,
      errorMessage: payload.error_message ?? null,
      importedRows: readImportedRows(payload.imported_rows),
      ...readMeasurement(payload),
    };
  } catch {
    return null;
  }
}

export function isTerminalRunStatus(status: string | undefined): boolean {
  return (
    status === "completed" || status === "failed" || status === "cancelled"
  );
}
