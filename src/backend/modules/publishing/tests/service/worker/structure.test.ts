import { describe, expect, it } from "vitest";

import type { FeatureClassStructure } from "@/core/oracle";

import {
  structureChanges,
  structureFacts,
} from "../../../service/worker/structure";

const structure: FeatureClassStructure = {
  columns: [
    {
      name: "ENTITY_ID",
      dataType: "NVARCHAR2",
      charLength: 255,
      scale: null,
      isNullable: false,
      hasDefault: false,
    },
  ],
  rowIdColumn: "OBJECTID",
  shape: { column: "SHAPE", srid: 5, coordinateSystemId: 4326 },
  hasUniqueEntityId: true,
  isVersioned: false,
  isArchived: false,
  behavior: null,
  tracking: null,
};

describe("structureChanges", () => {
  const facts = structureFacts(structure);

  it("finds none in the same structure, whatever the order", () => {
    const reordered = Object.fromEntries(Object.entries(facts).reverse());

    expect(structureChanges(reordered, facts)).toEqual([]);
  });

  it("names what was added, removed and changed", () => {
    const accepted = {
      ...facts,
      shape: "SHAPE srid 4 cs 4326",
      "column GONE": "NUMBER",
    };
    const current = { ...facts, "column NEW": "NCLOB" };

    expect(structureChanges(accepted, current)).toEqual([
      "column GONE was removed",
      "column NEW was added (NCLOB)",
      'shape: was "SHAPE srid 4 cs 4326", now "SHAPE srid 5 cs 4326"',
    ]);
  });
});
