import { describe, expect, it } from "vitest";

import type { ColumnMapping } from "@/shared/api/generated";

import {
  ALL_TABLES,
  EMPTY_CHOICE,
  initialChoice,
  mappingForScope,
  ownMappings,
} from "./mapping-form";

const BUILDINGS = { id: "CTB-1", name: "מבנים" };
const PARKS = { id: "CTB-2", name: "פארקים" };
const RAW = ["kind", "type"];

const mapping = (
  tableId: string,
  rawColumn: string,
  writeMode: ColumnMapping["write_mode"] = "only_empty",
): ColumnMapping => ({
  target_table_id: tableId,
  field_key: "material",
  raw_column: rawColumn,
  write_mode: writeMode,
  updated_at: "2026-01-01T00:00:00.000Z",
});

describe("ownMappings", () => {
  it("keeps only the column's mappings in its own tables", () => {
    const own = ownMappings({
      mappings: [
        mapping("CTB-1", "kind"),
        mapping("CTB-9", "kind"),
        { ...mapping("CTB-1", "kind"), field_key: "other" },
      ],
      fieldKey: "material",
      tables: [BUILDINGS],
    });
    expect(own).toEqual([mapping("CTB-1", "kind")]);
  });
});

describe("initialChoice", () => {
  it("starts empty when the column has no mapping", () => {
    expect(
      initialChoice({ own: [], tables: [BUILDINGS], rawColumns: RAW }),
    ).toBe(EMPTY_CHOICE);
  });

  it("starts on the one table's mapping", () => {
    const choice = initialChoice({
      own: [mapping("CTB-1", "type", "overwrite")],
      tables: [BUILDINGS],
      rawColumns: RAW,
    });
    expect(choice).toEqual({
      rawColumn: "type",
      writeMode: "overwrite",
      scope: ALL_TABLES,
    });
  });

  it("starts on all the tables when they share the mapping", () => {
    const choice = initialChoice({
      own: [mapping("CTB-1", "kind"), mapping("CTB-2", "kind")],
      tables: [BUILDINGS, PARKS],
      rawColumns: RAW,
    });
    expect(choice.scope).toBe(ALL_TABLES);
    expect(choice.rawColumn).toBe("kind");
  });

  it("starts on the first mapped table when the tables differ", () => {
    const choice = initialChoice({
      own: [mapping("CTB-2", "type"), mapping("CTB-1", "kind")],
      tables: [BUILDINGS, PARKS],
      rawColumns: RAW,
    });
    expect(choice).toEqual({
      rawColumn: "type",
      writeMode: "only_empty",
      scope: "CTB-2",
    });
  });

  it("starts on the mapped table when only one of the tables has a mapping", () => {
    const choice = initialChoice({
      own: [mapping("CTB-1", "kind")],
      tables: [BUILDINGS, PARKS],
      rawColumns: RAW,
    });
    expect(choice.scope).toBe("CTB-1");
  });

  it("does not pick a raw column that is gone", () => {
    const choice = initialChoice({
      own: [mapping("CTB-1", "gone")],
      tables: [BUILDINGS],
      rawColumns: RAW,
    });
    expect(choice.rawColumn).toBe("");
  });
});

describe("mappingForScope", () => {
  const own = [mapping("CTB-1", "kind"), mapping("CTB-2", "type")];

  it("gives the picked table's mapping", () => {
    expect(
      mappingForScope({ own, tables: [BUILDINGS, PARKS], scope: "CTB-2" }),
    ).toEqual(mapping("CTB-2", "type"));
  });

  it("gives none for all the tables when their mappings differ", () => {
    expect(
      mappingForScope({ own, tables: [BUILDINGS, PARKS], scope: ALL_TABLES }),
    ).toBeNull();
  });

  it("gives a single table its mapping whatever the scope", () => {
    expect(
      mappingForScope({
        own: [mapping("CTB-1", "kind")],
        tables: [BUILDINGS],
        scope: ALL_TABLES,
      }),
    ).toEqual(mapping("CTB-1", "kind"));
  });
});
