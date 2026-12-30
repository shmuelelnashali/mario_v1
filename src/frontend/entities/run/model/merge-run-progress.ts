import type { RunProgressState } from "./run-progress";

type RunPollData = {
  status?: string;
  progress?: number;
  stage?: string | null;
  error_message?: string | null;
  started_at?: string | null;
} | null;

function pickStatus(sse: RunProgressState | null, data: RunPollData): string {
  if (sse?.status) {
    return sse.status;
  }
  if (data?.status) {
    return data.status;
  }
  return "queued";
}

function pickProgress(sse: RunProgressState | null, data: RunPollData): number {
  if (sse) {
    return sse.progress;
  }
  if (typeof data?.progress === "number") {
    return data.progress;
  }
  return 0;
}

function pickStage(
  sse: RunProgressState | null,
  data: RunPollData,
): string | null {
  if (sse) {
    return sse.stage;
  }
  return data?.stage ?? null;
}

function pickError(
  sse: RunProgressState | null,
  data: RunPollData,
): string | null {
  if (sse) {
    return sse.errorMessage;
  }
  return data?.error_message ?? null;
}

function pickImportedRows(sse: RunProgressState | null): number | null {
  return sse?.importedRows ?? null;
}

function pickMeasured(sse: RunProgressState | null): {
  measuredLoaded: number | null;
  measuredTotal: number | null;
  measuredUnit: string | null;
} {
  return {
    measuredLoaded: sse?.measuredLoaded ?? null,
    measuredTotal: sse?.measuredTotal ?? null,
    measuredUnit: sse?.measuredUnit ?? null,
  };
}

export function mergeRunProgress(
  sseState: RunProgressState | null,
  data: RunPollData,
  isLoading: boolean,
): RunProgressState & { isLoading: boolean; startedAt: string | null } {
  return {
    status: pickStatus(sseState, data),
    progress: pickProgress(sseState, data),
    stage: pickStage(sseState, data),
    errorMessage: pickError(sseState, data),
    importedRows: pickImportedRows(sseState),
    ...pickMeasured(sseState),
    startedAt: data?.started_at ?? null,
    isLoading: isLoading && !sseState,
  };
}
