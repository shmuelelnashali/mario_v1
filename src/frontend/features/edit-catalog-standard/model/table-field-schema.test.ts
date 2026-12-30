import { describe, expect, it } from "vitest";

import { tableFieldFormSchemaFor, toParentFieldId } from "./table-field-schema";

const valid = {
  data_type: "text",
  fill_mode: "manual",
  parent_field_id: "",
  physical_name: "",
} as const;

const tableFieldFormSchema = tableFieldFormSchemaFor();

describe("tableFieldFormSchemaFor", () => {
  it("accepts an empty physical name (defaults to the key) and a valid key", () => {
    expect(tableFieldFormSchema.safeParse(valid).success).toBe(true);
    expect(
      tableFieldFormSchema.safeParse({ ...valid, physical_name: "road_name" })
        .success,
    ).toBe(true);
  });

  it("rejects an unsafe physical name and an unknown type", () => {
    expect(
      tableFieldFormSchema.safeParse({ ...valid, physical_name: "Bad Name" })
        .success,
    ).toBe(false);
    expect(
      tableFieldFormSchema.safeParse({ ...valid, data_type: "varchar" })
        .success,
    ).toBe(false);
  });

  it("limits a new physical name to 25 characters and keeps an old one", () => {
    const isValid = (name: string, current?: string) =>
      tableFieldFormSchemaFor(current).safeParse({
        ...valid,
        physical_name: name,
      }).success;

    expect(isValid("a".repeat(25))).toBe(true);
    expect(isValid("a".repeat(26))).toBe(false);
    expect(isValid("a".repeat(26), "a".repeat(26))).toBe(true);
    expect(isValid("a".repeat(27), "a".repeat(26))).toBe(false);
  });

  it("maps the empty parent to null", () => {
    expect(toParentFieldId("")).toBeNull();
    expect(toParentFieldId("TFD-1")).toBe("TFD-1");
  });
});
