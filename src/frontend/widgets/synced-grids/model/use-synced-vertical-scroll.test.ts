import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useSyncedVerticalScroll } from "./use-synced-vertical-scroll";

/** jsdom has no layout, so give the element a real scrollTop to write to. */
function createScroller() {
  const element = document.createElement("div");
  let scrollTop = 0;
  const setScrollTop = vi.fn((value: number) => {
    scrollTop = value;
  });
  Object.defineProperty(element, "scrollTop", {
    get: () => scrollTop,
    set: setScrollTop,
  });
  return { element, setScrollTop };
}

function scroll(element: HTMLElement, top: number) {
  element.scrollTop = top;
  fireEvent.scroll(element);
}

describe("useSyncedVerticalScroll", () => {
  it("mirrors scrolling in both directions", () => {
    const first = createScroller();
    const second = createScroller();
    renderHook(() => useSyncedVerticalScroll(first.element, second.element));

    scroll(first.element, 360);
    expect(second.element.scrollTop).toBe(360);

    scroll(second.element, 72);
    expect(first.element.scrollTop).toBe(72);
  });

  it("does not write back when the peer is already in place", () => {
    const first = createScroller();
    const second = createScroller();
    renderHook(() => useSyncedVerticalScroll(first.element, second.element));

    scroll(first.element, 360);
    second.setScrollTop.mockClear();
    first.setScrollTop.mockClear();
    // The follower's own scroll event (the echo) must not bounce back.
    fireEvent.scroll(second.element);

    expect(first.setScrollTop).not.toHaveBeenCalled();
    expect(second.setScrollTop).not.toHaveBeenCalled();
  });

  it("waits until both elements exist", () => {
    const first = createScroller();
    const { rerender } = renderHook(
      ({ second }: { second: HTMLElement | null }) =>
        useSyncedVerticalScroll(first.element, second),
      { initialProps: { second: null as HTMLElement | null } },
    );

    scroll(first.element, 100);
    const second = createScroller();
    rerender({ second: second.element });
    scroll(first.element, 200);

    expect(second.element.scrollTop).toBe(200);
  });

  it("stops syncing after unmount", () => {
    const first = createScroller();
    const second = createScroller();
    const { unmount } = renderHook(() =>
      useSyncedVerticalScroll(first.element, second.element),
    );

    unmount();
    scroll(first.element, 360);

    expect(second.element.scrollTop).toBe(0);
  });
});
