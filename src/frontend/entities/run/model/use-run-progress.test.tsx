import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";

import { useRunProgress } from "./use-run-progress";

class MockEventSource {
  static instances: MockEventSource[] = [];
  onerror: ((event: Event) => void) | null = null;
  url: string;
  private listeners = new Map<
    string,
    Set<(event: MessageEvent<string>) => void>
  >();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(
    type: string,
    listener: (event: MessageEvent<string>) => void,
  ) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  close() {
    // no-op
  }

  emit(type: string, data: unknown) {
    const event = { data: JSON.stringify(data) } as MessageEvent<string>;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

describe("useRunProgress", () => {
  afterEach(() => {
    MockEventSource.instances = [];
    vi.unstubAllGlobals();
  });

  it("merges poll data with SSE updates", async () => {
    configureApiClient();
    vi.stubGlobal("EventSource", MockEventSource);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useRunProgress("RUN-TEST-1"), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.status).toBe("running");
    });

    const source = MockEventSource.instances[0];
    expect(source?.url).toContain("/api/runs/RUN-TEST-1/events");
    source?.emit("progress", {
      status: "running",
      progress: 70,
      stage: "enrichment",
    });

    await waitFor(() => {
      expect(result.current.progress).toBe(70);
      expect(result.current.stage).toBe("enrichment");
    });
  });

  it("drops the previous run's SSE state when the run id changes", async () => {
    configureApiClient();
    vi.stubGlobal("EventSource", MockEventSource);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result, rerender } = renderHook(
      ({ runId }: { runId: string | null }) => useRunProgress(runId),
      { wrapper, initialProps: { runId: "RUN-OLD" } },
    );

    await waitFor(() => {
      expect(MockEventSource.instances.length).toBeGreaterThan(0);
    });
    MockEventSource.instances.at(-1)?.emit("progress", {
      status: "completed",
      progress: 100,
      stage: "done",
    });
    await waitFor(() => {
      expect(result.current.status).toBe("completed");
    });

    rerender({ runId: "RUN-NEW" });

    await waitFor(() => {
      expect(result.current.status).not.toBe("completed");
    });
  });
});
