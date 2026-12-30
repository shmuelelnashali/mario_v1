import { describe, expect, it } from "vitest";

import { getPaginationSync } from "./sync-pagination";

describe("getPaginationSync", () => {
  it("asks for nothing when both grids show the same page", () => {
    expect(
      getPaginationSync({ page: 3, pageSize: 100 }, { page: 3, pageSize: 100 }),
    ).toEqual({});
  });

  it("moves the peer to the page the user opened", () => {
    expect(
      getPaginationSync({ page: 4, pageSize: 100 }, { page: 3, pageSize: 100 }),
    ).toEqual({ page: 4 });
  });

  it("copies a new page size and then re-applies the page", () => {
    expect(
      getPaginationSync({ page: 0, pageSize: 50 }, { page: 0, pageSize: 100 }),
    ).toEqual({ pageSize: 50, page: 0 });
  });
});
