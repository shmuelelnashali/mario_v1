import { describe, expect, it } from "vitest";

import { buildFileServicePayload } from "../../../service/file-service/payload";

describe("buildFileServicePayload", () => {
  it("starts from fetchPaging true and the default size", () => {
    expect(buildFileServicePayload({})).toEqual({
      fetchPaging: true,
      size: 10000,
    });
  });

  it("wraps each non-empty field in match", () => {
    expect(
      buildFileServicePayload({
        item_id: ["ITEM-1"],
        layer_name: ["poles", "roads"],
      }),
    ).toEqual({
      fetchPaging: true,
      size: 10000,
      item_id: { match: ["ITEM-1"] },
      layer_name: { match: ["poles", "roads"] },
    });
  });

  it("drops empty arrays, empty strings and undefined fields", () => {
    expect(
      buildFileServicePayload({
        item_id: [],
        file_id: ["", "f1", ""],
        layer_name: undefined,
      }),
    ).toEqual({
      fetchPaging: true,
      size: 10000,
      file_id: { match: ["f1"] },
    });
  });

  it("uses the given size", () => {
    expect(buildFileServicePayload({}, 50).size).toBe(50);
  });

  it("wraps the time range and keeps only the bounds that are set", () => {
    expect(
      buildFileServicePayload({
        record_collection_time: { gt: "2026-01-01", lte: "" },
      }),
    ).toEqual({
      fetchPaging: true,
      size: 10000,
      record_collection_time: { match: { gt: "2026-01-01" } },
    });
  });

  it("omits an empty time range", () => {
    expect(buildFileServicePayload({ record_collection_time: {} })).toEqual({
      fetchPaging: true,
      size: 10000,
    });
  });
});
