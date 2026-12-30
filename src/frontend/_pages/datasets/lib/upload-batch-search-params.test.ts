import { describe, expect, it } from "vitest";

import { uploadBatchQueryFromSearchParams } from "./upload-batch-search-params";

describe("uploadBatchQueryFromSearchParams", () => {
  it("defaults to the caller's uploads and a page size of 10", () => {
    expect(uploadBatchQueryFromSearchParams({})).toMatchObject({
      scope: "mine",
      page: "1",
      page_size: "10",
    });
  });

  it("turns date inputs into day bounds and keeps an allowed page size", () => {
    expect(
      uploadBatchQueryFromSearchParams({
        scope: "all",
        from: "2026-01-01",
        to: "2026-01-31",
        page_size: "20",
      }),
    ).toMatchObject({
      scope: "all",
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-31T23:59:59.999Z",
      page_size: "20",
    });
  });
});
