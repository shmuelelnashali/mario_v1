import { vi } from "vitest";

/**
 * jsdom has no layout, so scroll containers measure 0x0 and TanStack Virtual
 * renders no rows. Give every element a size; undo it with `vi.restoreAllMocks()`.
 */
export function stubVirtualViewport(width = 1600, height = 900): void {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    height,
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
    height,
  );
}
