import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useProgressNow } from "./use-progress-now";

describe("useProgressNow", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances once a second while progress is visible", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const { result } = renderHook(() => useProgressNow(true));

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toBe(Date.parse("2026-01-01T00:00:01.000Z"));
  });

  it("updates now as soon as progress becomes visible", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const { result, rerender } = renderHook(
      ({ enabled }) => useProgressNow(enabled),
      { initialProps: { enabled: false } },
    );

    act(() => {
      vi.setSystemTime(new Date("2026-01-01T00:00:00.500Z"));
    });
    rerender({ enabled: true });

    expect(result.current).toBe(Date.parse("2026-01-01T00:00:00.500Z"));
  });

  it("stays still when progress is hidden", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const { result } = renderHook(() => useProgressNow(false));

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toBe(Date.parse("2026-01-01T00:00:00.000Z"));
  });
});
