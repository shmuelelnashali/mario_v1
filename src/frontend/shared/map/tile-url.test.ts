import { describe, expect, it } from "vitest";

import { datasetTileUrl, tileUrlTemplate } from "./tile-url";

describe("tileUrlTemplate", () => {
  it("joins base, source and the z/x/y placeholders", () => {
    const url = tileUrlTemplate("http://localhost:3001", "dataset_tiles");

    expect(url).toBe("http://localhost:3001/dataset_tiles/{z}/{x}/{y}");
  });

  it("drops trailing slashes from the base", () => {
    const url = tileUrlTemplate("https://tiles.example//", "dataset_tiles");

    expect(url).toBe("https://tiles.example/dataset_tiles/{z}/{x}/{y}");
  });
});

describe("datasetTileUrl", () => {
  it("targets dataset_tiles with the raw table as ?table=", () => {
    expect(
      datasetTileUrl("http://localhost:3001", "stg_raw_7jd6rfk68a6g616p"),
    ).toBe(
      "http://localhost:3001/dataset_tiles/{z}/{x}/{y}?table=stg_raw_7jd6rfk68a6g616p",
    );
  });

  it("adds the compiled filter as ?view= when there is one", () => {
    expect(
      datasetTileUrl("http://localhost:3001", "stg_raw_7jd6rfk68a6g616p", {
        viewId: "MVW-0123456789abcdef0123456789abcdef",
      }),
    ).toBe(
      "http://localhost:3001/dataset_tiles/{z}/{x}/{y}?table=stg_raw_7jd6rfk68a6g616p&view=MVW-0123456789abcdef0123456789abcdef",
    );
  });

  it("adds the selection and its revision when there is one", () => {
    expect(
      datasetTileUrl("http://localhost:3001", "stg_raw_7jd6rfk68a6g616p", {
        selection: { key: "MSL-test-selection", rev: 7 },
      }),
    ).toBe(
      "http://localhost:3001/dataset_tiles/{z}/{x}/{y}?table=stg_raw_7jd6rfk68a6g616p&selection=MSL-test-selection&rev=7",
    );
  });
});
