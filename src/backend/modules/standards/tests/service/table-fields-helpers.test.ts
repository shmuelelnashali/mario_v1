import { describe, expect, it, vi } from "vitest";

import { ValidationError } from "@/core/errors";

import {
  assertValuesFitNewType,
  insertTableFieldRow,
} from "../../service/table-fields-helpers";

const listValuesForField = vi.hoisted(() => vi.fn());
vi.mock("../../repository", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listValuesForField,
}));

const input = {
  catalogId: "CAT-1",
  typeParams: {},
  fillMode: "manual" as const,
  depthInfo: { parentFieldId: null, depth: 0, parentDepth: 0 },
};

describe("insertTableFieldRow physical_name guard", () => {
  it("rejects an explicit name that is a work system column, before any DB call", async () => {
    await expect(
      insertTableFieldRow({
        ...input,
        fieldDefKey: "category",
        body: {
          field_definition_id: "FLD-1",
          catalog_table_id: "CTB-1",
          data_type: "text",
          physical_name: "row_notes",
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a name too long for the target, explicit or from the field key", async () => {
    const body = {
      field_definition_id: "FLD-1",
      catalog_table_id: "CTB-1",
      data_type: "text" as const,
    };
    const name = "a".repeat(26);

    for (const attempt of [
      { ...input, fieldDefKey: name, body },
      { ...input, fieldDefKey: "ok", body: { ...body, physical_name: name } },
    ]) {
      await expect(insertTableFieldRow(attempt)).rejects.toMatchObject({
        fieldErrors: [
          { path: "physical_name", message: "Must be at most 25 characters" },
        ],
      });
    }
  });

  it("rejects a defaulted name (field key) that is a work system column", async () => {
    await expect(
      insertTableFieldRow({
        ...input,
        fieldDefKey: "ref_id",
        body: {
          field_definition_id: "FLD-1",
          catalog_table_id: "CTB-1",
          data_type: "text",
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("assertValuesFitNewType", () => {
  it("reports every code that does not fit the new type, not just the first", async () => {
    listValuesForField.mockResolvedValue([
      { code: "10" },
      { code: "A1" },
      { code: "B2" },
    ]);

    const failure = await assertValuesFitNewType("TFD-1", "short", {}).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ValidationError);
    expect((failure as ValidationError).fieldErrors).toEqual([
      { path: "data_type", message: "Invalid code: A1" },
      { path: "data_type", message: "Invalid code: B2" },
    ]);
  });

  it("passes when all codes fit", async () => {
    listValuesForField.mockResolvedValue([{ code: "1" }, { code: "2" }]);
    await expect(
      assertValuesFitNewType("TFD-1", "short", {}),
    ).resolves.toBeUndefined();
  });
});
