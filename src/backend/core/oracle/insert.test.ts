import { describe, expect, it } from "vitest";

import type { FeatureClassStructure } from "./feature-class";
import { insertSql, quoteOracleName } from "./insert";

const structure: FeatureClassStructure = {
  columns: [],
  rowIdColumn: "OBJECTID",
  shape: { column: "SHAPE", srid: 300001, coordinateSystemId: 4326 },
  hasUniqueEntityId: true,
  isVersioned: false,
  isArchived: false,
  behavior: null,
  tracking: null,
};
const target = { owner: "GIS", tableName: "ROADS_LINE", structure };

describe("insertSql", () => {
  it("numbers the binds in the order of the statement, text last", () => {
    expect(
      insertSql(target, [
        { name: "TITLE", kind: "text" },
        { name: "AMOUNT", kind: "number" },
        { name: "EDITOR", kind: "server", serverValue: "session_user" },
        { name: "EDITED", kind: "timestamp", serverValue: "utc_now" },
      ]),
    ).toBe(
      `INSERT INTO "GIS"."ROADS_LINE" ("OBJECTID", "SHAPE", "AMOUNT", "EDITOR", "EDITED", "TITLE") VALUES (sde.gdb_util.next_rowid('GIS', 'ROADS_LINE'), sde.st_geomfromwkb(:1, 300001), :2, USER, COALESCE(TO_TIMESTAMP(:3, 'YYYY-MM-DD HH24:MI:SS.FF3'), SYS_EXTRACT_UTC(SYSTIMESTAMP)), :4)`,
    );
  });

  it("leaves the shape out of a plain table", () => {
    const plain = { ...target, structure: { ...structure, shape: null } };

    expect(insertSql(plain, [{ name: "TITLE", kind: "text" }])).toContain(
      `("OBJECTID", "TITLE") VALUES (sde.gdb_util.next_rowid('GIS', 'ROADS_LINE'), :1)`,
    );
  });
});

describe("quoteOracleName", () => {
  it("refuses anything but a plain upper-case name", () => {
    expect(quoteOracleName("A_1$#")).toBe('"A_1$#"');
    for (const name of ['A"B', "a", "A B", "1A", ""]) {
      expect(() => quoteOracleName(name)).toThrow("Unsafe Oracle identifier");
    }
  });
});
