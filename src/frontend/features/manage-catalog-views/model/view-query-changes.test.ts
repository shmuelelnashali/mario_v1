import { describe, expect, it } from "vitest";

import { diffViewQuery } from "./view-query-changes";
import type { ViewQueryFormValues } from "./view-query-schema";
import { copy } from "@/shared/copy";

const formCopy = copy.catalogs.views.form;

const base: ViewQueryFormValues = {
  name: "ROADS_VIEW",
  alias: "Roads",
  description: "",
  table_ids: ["CTB-1"],
  field_keys: ["entity_id", "geom"],
  geometry_field_key: "geom",
  sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 1",
};

const sources = {
  tables: [{ id: "CTB-1", display_name: "Roads table" }],
  definitions: [{ key: "geom", label_he: "Geometry" }],
};

describe("diffViewQuery", () => {
  it("ignores surrounding whitespace in alias and description", () => {
    expect(
      diffViewQuery({
        ...sources,
        before: base,
        after: { ...base, alias: " Roads ", description: " " },
      }),
    ).toEqual([]);
  });

  it("lists changed values with readable names", () => {
    const changes = diffViewQuery({
      ...sources,
      before: { ...base, geometry_field_key: "" },
      after: {
        ...base,
        alias: "Ways",
        description: "Main",
        table_ids: ["CTB-1", "CTB-2"],
        field_keys: ["geom", "entity_id"],
        sql_text: "CREATE VIEW ROADS_VIEW AS SELECT 2",
      },
    });

    expect(changes.map((change) => change.label)).toEqual([
      formCopy.alias,
      formCopy.description,
      formCopy.tables,
      formCopy.selectedFields,
      formCopy.geometry,
      formCopy.sql,
    ]);
    expect(changes[1]?.before).toBe("");
    expect(changes[2]?.after).toBe("Roads table, CTB-2");
    expect(changes[3]?.after).toBe("Geometry, entity_id");
    expect(changes[4]).toMatchObject({
      before: "",
      after: "Geometry",
      isCode: false,
    });
    expect(changes[5]?.isCode).toBe(true);
  });
});
