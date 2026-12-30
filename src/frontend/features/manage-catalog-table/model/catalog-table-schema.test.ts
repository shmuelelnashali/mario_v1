import { describe, expect, it } from "vitest";

import type { CatalogTable } from "@/entities/catalog";

import {
  catalogTableFormSchemaFor,
  toCatalogTableFormValues,
} from "./catalog-table-schema";

const table = (key: string): CatalogTable => ({
  id: "CTB-1",
  catalog_id: "CAT-1",
  key,
  alias: "Roads",
  display_name: "Roads",
  description: null,
  sde_owner: "",
  sde_password: "",
  is_active: true,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  row_version: 1,
});

describe("catalogTableFormSchemaFor", () => {
  it("limits the key of a new table to 19 characters", () => {
    const isValid = (key: string) =>
      catalogTableFormSchemaFor().safeParse(
        toCatalogTableFormValues(table(key)),
      ).success;

    expect(isValid("a".repeat(19))).toBe(true);
    expect(isValid("a".repeat(20))).toBe(false);
  });

  it("lets a table with a longer key be edited", () => {
    const old = table("a".repeat(40));

    expect(
      catalogTableFormSchemaFor(old).safeParse(toCatalogTableFormValues(old))
        .success,
    ).toBe(true);
  });
});
