import { describe, expect, it } from "vitest";

import {
  createTableFieldBodySchema,
  patchTableFieldBodySchema,
} from "../schemas/fields";

const base = {
  field_definition_id: "FLD-1",
  catalog_table_id: "CTB-1",
  data_type: "text" as const,
};

describe("table field physical_name", () => {
  it("accepts a safe column name", () => {
    const parsed = createTableFieldBodySchema.safeParse({
      ...base,
      physical_name: "category",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects names that are not safe identifiers on create and patch", () => {
    for (const physical_name of ["Has Space", 'quo"te', "שם", "1st"]) {
      expect(
        createTableFieldBodySchema.safeParse({ ...base, physical_name })
          .success,
        physical_name,
      ).toBe(false);
      expect(
        patchTableFieldBodySchema.safeParse({ physical_name }).success,
        physical_name,
      ).toBe(false);
    }
  });
});
