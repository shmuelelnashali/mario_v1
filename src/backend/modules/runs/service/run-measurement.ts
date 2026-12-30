import "server-only";

import type { RunSseEvent } from "@/core/http/sse";

export type RunMeasurementUnit =
  "rows" | "bytes" | "indexes" | "tables" | "records";

export type RunMeasurement = {
  stage: string;
  loaded: number;
  /** Null when only the running count is known. */
  total: number | null;
  unit: RunMeasurementUnit;
};

type MeasurementListener = (measurement: RunMeasurement) => void;

const MEASUREMENT_THROTTLE_MS = 100;

const measurements = new Map<string, RunMeasurement>();
const listeners = new Map<string, Set<MeasurementListener>>();
const lastNotifyAt = new Map<string, number>();
const pendingNotify = new Map<string, ReturnType<typeof setTimeout>>();

export function setRunMeasurement(
  runId: string,
  measurement: RunMeasurement,
): void {
  if (measurement.total !== null && measurement.total <= 0) {
    return;
  }
  measurements.set(runId, measurement);
  scheduleNotify(runId, measurement);
}

export function clearRunMeasurement(runId: string): void {
  measurements.delete(runId);
  lastNotifyAt.delete(runId);
  const pending = pendingNotify.get(runId);
  if (pending) {
    clearTimeout(pending);
    pendingNotify.delete(runId);
  }
}

function readRunMeasurement(
  runId: string,
  stage: string | null,
): RunMeasurement | null {
  if (!stage) {
    return null;
  }
  const current = measurements.get(runId);
  if (!current || current.stage !== stage) {
    return null;
  }
  if (current.total !== null && current.total <= 0) {
    return null;
  }
  return current;
}

export function attachRunMeasurement(
  event: RunSseEvent,
  runId: string,
): RunSseEvent {
  const measured = readRunMeasurement(runId, event.stage ?? null);
  if (!measured) {
    return event;
  }
  return {
    ...event,
    measured_loaded: measured.loaded,
    ...(measured.total === null ? {} : { measured_total: measured.total }),
    measured_unit: measured.unit,
  };
}

/** Live updates for one run's measured progress. Returns unsubscribe. */
export function subscribeRunMeasurement(
  runId: string,
  listener: MeasurementListener,
): () => void {
  const set = listeners.get(runId) ?? new Set<MeasurementListener>();
  set.add(listener);
  listeners.set(runId, set);
  return () => {
    const current = listeners.get(runId);
    if (!current) {
      return;
    }
    current.delete(listener);
    if (current.size === 0) {
      listeners.delete(runId);
    }
  };
}

function scheduleNotify(runId: string, measurement: RunMeasurement): void {
  const isComplete =
    measurement.total !== null && measurement.loaded >= measurement.total;
  if (isComplete) {
    const pending = pendingNotify.get(runId);
    if (pending) {
      clearTimeout(pending);
      pendingNotify.delete(runId);
    }
    emitNotify(runId, measurement);
    return;
  }

  const now = Date.now();
  const last = lastNotifyAt.get(runId) ?? 0;
  const wait = MEASUREMENT_THROTTLE_MS - (now - last);
  if (wait <= 0) {
    emitNotify(runId, measurement);
    return;
  }
  if (pendingNotify.has(runId)) {
    return;
  }
  pendingNotify.set(
    runId,
    setTimeout(() => {
      pendingNotify.delete(runId);
      const latest = measurements.get(runId);
      if (latest) {
        emitNotify(runId, latest);
      }
    }, wait),
  );
}

function emitNotify(runId: string, measurement: RunMeasurement): void {
  lastNotifyAt.set(runId, Date.now());
  const set = listeners.get(runId);
  if (!set) {
    return;
  }
  for (const listener of set) {
    listener(measurement);
  }
}
