import { describe, expect, it } from "vitest";

import {
  toViewQueryFormValues,
  viewQueryFormSchema,
} from "./view-query-schema";
import type { ViewQueryField } from "./view-query-fields";
import { copy } from "@/shared/copy";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";

const fields: ViewQueryField[] = [
  {
    key: "entity_id",
    label: "Entity",
    physicalName: "entity_id",
    dataType: "guid",
  },
  {
    key: "last_update_mizpe",
    label: "Updated",
    physicalName: "last_update_mizpe",
    dataType: "date",
  },
  {
    key: "geom",
    label: "Geometry",
    physicalName: "geom",
    dataType: "wkt",
  },
];

const valid = {
  name: "ROADS_VIEW",
  alias: "Roads",
  description: "",
  table_ids: ["CTB-TEST-1"],
  field_keys: ["entity_id", "last_update_mizpe", "geom"],
  geometry_field_key: "geom",
  sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
};

describe("viewQueryFormSchema", () => {
  it("rejects a name that does not end with _VIEW", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse({ ...valid, name: "ROADS" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        copy.catalogs.views.form.nameSuffix,
      );
    }
  });

  it("rejects a duplicate name on create", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: ["ROADS_VIEW"],
    }).safeParse(valid);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.message === copy.catalogs.views.form.nameTaken,
        ),
      ).toBe(true);
    }
  });

  it("ignores the current SQL text for generate checks", () => {
    const schema = viewQueryFormSchema({
      fields,
      existingNames: [],
      shouldCheckSql: false,
    });
    expect(schema.safeParse({ ...valid, sql_text: "" }).success).toBe(true);
    expect(
      schema.safeParse({ ...valid, sql_text: "a".repeat(200_001) }).success,
    ).toBe(true);
  });

  it("rejects more tables or fields than the save contract allows", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse({
      ...valid,
      table_ids: Array.from({ length: 501 }, (_, index) => `CTB-${index}`),
      field_keys: [
        ...valid.field_keys,
        ...Array.from({ length: 1000 }, (_, index) => `f${index}`),
      ],
    });
    expect(
      result.error?.issues.map((issue) => [issue.path[0], issue.message]),
    ).toEqual([
      ["table_ids", copy.catalogs.views.form.tooMany],
      ["field_keys", copy.catalogs.views.form.tooMany],
    ]);
  });

  it("accepts a complete query", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("rejects missing alias, layers, required fields, geometry, and SQL", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse({
      ...valid,
      name: "",
      alias: " ",
      table_ids: [],
      field_keys: [],
      geometry_field_key: "",
      sql_text: "  ",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toEqual(
        expect.arrayContaining([
          copy.catalogs.views.form.nameRequired,
          copy.catalogs.views.form.aliasRequired,
          copy.catalogs.views.form.tablesRequired,
          copy.catalogs.views.form.requiredFields,
          copy.catalogs.views.form.geometryRequired,
          copy.catalogs.views.form.sqlRequired,
        ]),
      );
    }
  });

  it("explains why no geometry field can be chosen", () => {
    const geometryMessage = (
      available: readonly ViewQueryField[],
      fieldKeys: string[],
    ) => {
      const result = viewQueryFormSchema({
        fields: available,
        existingNames: [],
      }).safeParse({ ...valid, field_keys: fieldKeys, geometry_field_key: "" });
      return result.error?.issues.find(
        (issue) => issue.path[0] === "geometry_field_key",
      )?.message;
    };
    const withoutGeometry = ["entity_id", "last_update_mizpe"];

    expect(geometryMessage(fields, withoutGeometry)).toBe(
      copy.catalogs.views.form.geometryNotSelected.replace(
        "{fields}",
        "Geometry",
      ),
    );
    expect(geometryMessage(fields.slice(0, 2), withoutGeometry)).toBe(
      copy.catalogs.views.form.geometryMissingInTables,
    );
    expect(geometryMessage(fields, valid.field_keys)).toBe(
      copy.catalogs.views.form.geometryRequired,
    );
  });

  it("rejects text longer than the save contract allows", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse({ ...valid, description: "a".repeat(4001) });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        copy.catalogs.views.form.tooLong,
      );
    }
  });

  it("rejects a name with characters outside the allowed set", () => {
    const result = viewQueryFormSchema({
      fields,
      existingNames: [],
    }).safeParse({ ...valid, name: "roads_VIEW" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.message === copy.catalogs.views.form.nameInvalid,
        ),
      ).toBe(true);
    }
  });
});

describe("toViewQueryFormValues", () => {
  it("loads the latest version fields in sort order", () => {
    const values = toViewQueryFormValues(
      makeCatalogView({
        latest_version: {
          id: "VWV-1",
          view_id: "VWS-1",
          catalog_id: "CAT-TEST-1",
          version_number: 1,
          alias: "Roads",
          description: "Layer",
          sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
          geometry_field_key: "geom",
          table_ids: ["CTB-TEST-1"],
          fields: [
            { field_key: "geom", sort_order: 2 },
            { field_key: "entity_id", sort_order: 0 },
          ],
          entity_status: null,
          stream_status: null,
          created_at: "2026-01-01T00:00:00.000Z",
          created_by: null,
        },
      }),
    );
    expect(values.field_keys).toEqual(["entity_id", "geom"]);
    expect(values.geometry_field_key).toBe("geom");
  });
});
