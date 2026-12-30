import { describe, expect, it } from "vitest";

import type { PublishGeometry, PublishRow } from "@/core/physical";

import type {
  PlannedColumn,
  PublishField,
} from "../../../service/worker/column-plan";
import {
  kindOfRow,
  toInsertRow,
  toUtcTimestamp,
} from "../../../service/worker/row-values";

describe("toUtcTimestamp", () => {
  it.each([
    ["2026-01-02", "2026-01-02 00:00:00.000"],
    ["2026-01-02 03:04", "2026-01-02 03:04:00.000"],
    ["2026-01-02T03:04:05Z", "2026-01-02 03:04:05.000"],
    ["2026-01-02T03:04:05.6789+02:00", "2026-01-02 01:04:05.678"],
    ["2026-01-01T23:30:00-0130", "2026-01-02 01:00:00.000"],
  ])("reads %s", (raw, expected) => {
    expect(toUtcTimestamp(raw)).toBe(expected);
  });

  it.each(["02/01/2026", "2026-02-30", "2026-13-01", "2026-01-02T25:00", ""])(
    "does not guess %j",
    (raw) => {
      expect(toUtcTimestamp(raw)).toBeNull();
    },
  );
});

function column(
  dataType: PublishField["dataType"],
  overrides: Partial<PublishField> = {},
  charLength: number | null = null,
): PlannedColumn {
  const field = {
    physicalName: dataType,
    dataType,
    typeParams: dataType === "date" ? { with_time: true } : {},
    isId: false,
    ...overrides,
  };
  return { insert: { name: "C", kind: "text" }, field, charLength };
}

function row(fields: PublishRow["fields"]): PublishRow {
  return { row_id: "r", was_started: false, fields, geometry: null };
}

const convert = (value: string | null, planned: PlannedColumn) =>
  toInsertRow(row({ [planned.field?.physicalName ?? ""]: value }), [planned]);

describe("toInsertRow", () => {
  const guid = "0a1b2c3d-0000-4000-8000-00000000abcd";

  it.each([
    ["text", " as is ", " as is "],
    ["short", "-3", -3],
    ["long", "2147483647", 2147483647],
    ["double", "1.25", 1.25],
    ["bool", "yes", 1],
    ["bool", "false", 0],
    ["guid", guid, `{${guid.toUpperCase()}}`],
    ["date", "2026-01-02", "2026-01-02 00:00:00.000"],
    ["long", null, null],
    ["text", "", null],
  ] as const)("writes %s %j as %j", (type, raw, expected) => {
    expect(convert(raw, column(type))).toEqual({
      insert: { values: [expected], wkb: null },
    });
  });

  it("refuses what the type or the column does not take", () => {
    expect(convert("40000", column("short"))).toEqual({
      reason: "short is not a valid short",
    });
    expect(convert("abcd", column("text", {}, 3))).toEqual({
      reason: "text is 4 characters long, the column holds 3",
    });
    expect(convert(null, column("guid", { isId: true }))).toEqual({
      reason: "guid is empty",
    });
  });

  it("names every wrong value of the row, never the value", () => {
    const result = toInsertRow(row({ long: "secret", bool: "maybe" }), [
      column("long"),
      column("bool"),
    ]);

    expect(result).toEqual({
      reason: "long is not a valid long; bool is not a valid bool",
    });
  });

  it("leaves a place for columns the database fills", () => {
    const server: PlannedColumn = {
      insert: { name: "U", kind: "server", serverValue: "session_user" },
      field: null,
      charLength: null,
    };

    expect(toInsertRow(row({ long: "1" }), [server, column("long")])).toEqual({
      insert: { values: [null, 1], wkb: null },
    });
  });
});

describe("kindOfRow", () => {
  const geometry = (overrides: Partial<PublishGeometry>) =>
    kindOfRow({
      geometry: {
        type: "POINT",
        is_empty: false,
        dimensions: 2,
        wkb: Buffer.alloc(21),
        ...overrides,
      },
    });

  it("sends each geometry to its class", () => {
    expect(kindOfRow({ geometry: null })).toEqual({ kind: "EMPTY" });
    expect(geometry({})).toEqual({ kind: "POINT" });
    expect(geometry({ type: "MULTILINESTRING" })).toEqual({ kind: "LINE" });
    expect(geometry({ type: "MULTIPOLYGON" })).toEqual({ kind: "POLYGON" });
  });

  it.each([
    [{ type: null }, "cannot be read"],
    [{ is_empty: true }, "has no points"],
    [{ dimensions: 3 }, "Z or M"],
    [{ type: "GEOMETRYCOLLECTION" }, "No feature class"],
  ])("refuses %j", (overrides, reason) => {
    expect(geometry(overrides)).toEqual({
      reason: expect.stringContaining(reason),
    });
  });
});
