import { describe, expect, it } from "vitest";

import {
  createCatalogTableBodySchema,
  patchCatalogBodySchema,
  patchCatalogTableBodySchema,
} from "../schemas";

describe("catalogs schemas", () => {
  it("keeps new table keys short enough for the <KEY>_MULTIPOINT feature class", () => {
    const base = { alias: "Roads", display_name: "Roads" };
    const maxKey = `a${"b".repeat(18)}`;
    expect(
      createCatalogTableBodySchema.safeParse({ ...base, key: maxKey }).success,
    ).toBe(true);
    expect(
      createCatalogTableBodySchema.safeParse({ ...base, key: `${maxKey}c` })
        .success,
    ).toBe(false);
  });

  it("does not accept a key change on catalogs or tables once created", () => {
    expect(patchCatalogBodySchema.safeParse({ key: "other" }).success).toBe(
      false,
    );
    expect(
      patchCatalogTableBodySchema.safeParse({ key: "other" }).success,
    ).toBe(false);
    expect(
      patchCatalogBodySchema.safeParse({ key: "other", alias: "Other" }).data,
    ).toEqual({ alias: "Other" });
  });
});
