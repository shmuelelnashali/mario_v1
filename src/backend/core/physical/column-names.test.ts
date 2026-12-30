import { describe, expect, it } from "vitest";

import {
  RESERVED_WRK_COLUMNS,
  physicalColumnNameProblem,
} from "./column-names";

describe("physicalColumnNameProblem", () => {
  it("accepts ordinary field names", () => {
    expect(physicalColumnNameProblem("category")).toBeNull();
    expect(physicalColumnNameProblem("sub_essence_2")).toBeNull();
  });

  it("rejects names that are not safe identifiers", () => {
    for (const bad of ["", "1abc", "Cat", "a b", 'a"b', "שם", "a".repeat(64)]) {
      expect(physicalColumnNameProblem(bad), bad).not.toBeNull();
    }
  });

  it("rejects every work system column", () => {
    for (const name of RESERVED_WRK_COLUMNS) {
      expect(physicalColumnNameProblem(name), name).toContain("reserved");
    }
  });
});
