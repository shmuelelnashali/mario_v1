import { describe, expect, it } from "vitest";

import { createSseResponse, encodeSseEvent } from "./sse";

describe("sse helpers", () => {
  it("encodes named events", () => {
    const payload = encodeSseEvent({
      type: "progress",
      run_id: "RUN-1",
      progress: 10,
      status: "running",
    });
    expect(payload).toContain("event: progress");
    expect(payload).toContain('"run_id":"RUN-1"');
    expect(payload).toContain('"progress":10');
  });

  it("wraps a stream as an SSE response", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            encodeSseEvent({
              type: "completed",
              run_id: "RUN-1",
              status: "completed",
              progress: 100,
            }),
          ),
        );
        controller.close();
      },
    });
    const response = createSseResponse(stream);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const text = await response.text();
    expect(text).toContain("event: completed");
  });
});
