import { describe, expect, it } from "vitest";

import {
  csvRecord,
  METADATA_COLUMNS,
  tableColumns,
  toTableRow,
} from "../../../service/file-service/feature-table";

describe("toTableRow", () => {
  it("puts geometry and metadata first and keeps every value as text", () => {
    const row = toTableRow({
      geometry: "POINT (1 2)",
      feature_id: 7,
      layer_name: "poles",
      file_id: "FILE-1",
      feature_attributes: JSON.stringify([
        { key: "height", value: 12 },
        { key: "note", value: "" },
        { key: "owner", value: null },
      ]),
    });
    expect(Object.keys(row).slice(0, 3)).toEqual([
      "geometry",
      "feature_id",
      "layer_name",
    ]);
    expect(row).toMatchObject({
      geometry: "POINT (1 2)",
      feature_id: "7",
      item_id: null,
      height: "12",
      note: "",
      owner: null,
    });
  });

  it("prefixes an attribute named like a metadata column", () => {
    const row = toTableRow({
      feature_id: "F1",
      feature_attributes: JSON.stringify([
        { key: "feature_id", value: "other" },
        { key: "geometry", value: "x" },
      ]),
    });
    expect(row.feature_id).toBe("F1");
    expect(row["attr.feature_id"]).toBe("other");
    expect(row["attr.geometry"]).toBe("x");
    expect(row.geometry).toBeNull();
  });

  it.each([
    ["missing", undefined],
    ["not JSON", "{oops"],
    ["not a list", '{"a":1}'],
  ])("ignores attributes that are %s", (_label, attributes) => {
    const row = toTableRow({ feature_attributes: attributes });
    expect(Object.keys(row)).toEqual(["geometry", ...METADATA_COLUMNS]);
  });

  it("skips attribute entries without a usable key and stringifies objects", () => {
    const row = toTableRow({
      feature_attributes: [
        { key: "", value: "x" },
        { value: "y" },
        "text",
        { key: "tags", value: { a: 1 } },
        { key: "flag", value: true },
      ],
    });
    expect(row.tags).toBe('{"a":1}');
    expect(row.flag).toBe("true");
    expect(Object.keys(row)).not.toContain("");
  });
});

describe("tableColumns", () => {
  it("lists geometry, metadata, then attributes in first-seen order", () => {
    const columns = tableColumns(
      new Set(["name", "geometry", "feature_id", "height"]),
    );
    expect(columns).toEqual([
      "geometry",
      ...METADATA_COLUMNS,
      "name",
      "height",
    ]);
  });
});

describe("csvRecord", () => {
  it("quotes text, leaves missing values empty and escapes quotes", () => {
    expect(
      csvRecord(["a", "b", "c", "d"], { a: "x", b: "", c: null, d: 'q"q' }),
    ).toBe('"x","",,"q""q"\n');
  });
});
