import "server-only";

export type RunSseEventType =
  "progress" | "stage" | "completed" | "failed" | "heartbeat";

export type RunSseEvent = {
  type: RunSseEventType;
  run_id: string;
  progress?: number;
  stage?: string | null;
  status?: string;
  error_message?: string | null;
  dataset_id?: string | null;
  /** Measured row count for the stage's layer, once the import has counted it. */
  imported_rows?: number;
  /** Counted progress of the current stage. Omitted when the stage has no total. */
  measured_loaded?: number;
  measured_total?: number;
  measured_unit?: "rows" | "bytes" | "indexes" | "tables" | "records";
};

export function encodeSseEvent(event: RunSseEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export function createSseResponse(
  stream: ReadableStream<Uint8Array>,
): Response {
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
