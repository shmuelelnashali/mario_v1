import { describe, expect, it } from "vitest";

import {
  GDB_LIMITATION_NOTES,
  parseGdbTable,
} from "../../../service/parsers/gdb";

describe("gdb parser", () => {
  it("documents Node-only limits", () => {
    expect(GDB_LIMITATION_NOTES.length).toBeGreaterThan(0);
    expect(GDB_LIMITATION_NOTES.join(" ")).toMatch(/GDAL/i);
  });

  it("returns a placeholder table for limited parse", () => {
    const table = parseGdbTable({ layerKey: "pipes" });
    expect(table.columns).toEqual(["gdb_layer", "note"]);
    expect(table.rows[0]?.gdb_layer).toBe("pipes");
  });
});
