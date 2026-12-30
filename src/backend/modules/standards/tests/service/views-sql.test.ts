import { describe, expect, it } from "vitest";

import { buildCreateViewSql } from "../../service/views-sql";

const roads = { id: "CTB-1", key: "roads", sde_owner: "sde" };
const parcels = { id: "CTB-2", key: "parcels", sde_owner: "" };

describe("buildCreateViewSql", () => {
  it("builds CREATE VIEW with ordered columns for one table", () => {
    const sql = buildCreateViewSql({
      name: "ROADS_VIEW",
      tables: [roads],
      fieldKeys: ["entity_id", "shape"],
      sources: [
        {
          tableId: "CTB-1",
          fieldKey: "entity_id",
          physicalName: "entity_id",
          dataType: "guid",
          typeParams: {},
        },
        {
          tableId: "CTB-1",
          fieldKey: "shape",
          physicalName: "shape",
          dataType: "wkt",
          typeParams: {},
        },
      ],
    });
    expect(sql).toBe(
      [
        "CREATE VIEW ROADS_VIEW AS",
        "SELECT ROADS.ENTITY_ID AS ENTITY_ID, ROADS.SHAPE AS SHAPE",
        "FROM SDE.ROADS ROADS",
      ].join("\n"),
    );
  });

  it("unions tables and fills a missing field with CAST NULL", () => {
    const sql = buildCreateViewSql({
      name: "MIX_VIEW",
      tables: [roads, parcels],
      fieldKeys: ["entity_id", "last_update_mizpe"],
      sources: [
        {
          tableId: "CTB-1",
          fieldKey: "entity_id",
          physicalName: "entity_id",
          dataType: "guid",
          typeParams: {},
        },
        {
          tableId: "CTB-1",
          fieldKey: "last_update_mizpe",
          physicalName: "last_update_mizpe",
          dataType: "date",
          typeParams: {},
        },
        {
          tableId: "CTB-2",
          fieldKey: "entity_id",
          physicalName: "entity_id",
          dataType: "guid",
          typeParams: {},
        },
      ],
    });
    expect(sql).toContain("UNION ALL");
    expect(sql).toContain("CAST(NULL AS DATE) AS LAST_UPDATE_MIZPE");
    expect(sql).toContain("FROM PARCELS PARCELS");
  });

  it("quotes Oracle reserved words", () => {
    const sql = buildCreateViewSql({
      name: "ROADS_VIEW",
      tables: [{ id: "CTB-1", key: "level", sde_owner: "user" }],
      fieldKeys: ["date"],
      sources: [
        {
          tableId: "CTB-1",
          fieldKey: "date",
          physicalName: "comment",
          dataType: "date",
          typeParams: {},
        },
      ],
    });
    expect(sql).toContain('SELECT "LEVEL"."COMMENT" AS "DATE"');
    expect(sql).toContain('FROM "USER"."LEVEL" "LEVEL"');
  });

  it("caps the NVARCHAR2 length of a missing text field", () => {
    const missingCast = (typeParams: Record<string, unknown>) =>
      buildCreateViewSql({
        name: "MIX_VIEW",
        tables: [roads, parcels],
        fieldKeys: ["name"],
        sources: [
          {
            tableId: "CTB-1",
            fieldKey: "name",
            physicalName: "name",
            dataType: "text",
            typeParams,
          },
        ],
      });
    expect(missingCast({})).toContain("CAST(NULL AS NVARCHAR2(2000))");
    expect(missingCast({ max_length: 5000 })).toContain(
      "CAST(NULL AS NVARCHAR2(2000))",
    );
    expect(missingCast({ max_length: 80 })).toContain(
      "CAST(NULL AS NVARCHAR2(80))",
    );
  });

  it("omits transliterated companion fields", () => {
    const sql = buildCreateViewSql({
      name: "ROADS_VIEW",
      tables: [roads],
      fieldKeys: ["name", "name_trnsltr"],
      sources: [
        {
          tableId: "CTB-1",
          fieldKey: "name",
          physicalName: "name",
          dataType: "text",
          typeParams: { max_length: 80 },
        },
        {
          tableId: "CTB-1",
          fieldKey: "name_trnsltr",
          physicalName: "name_trnsltr",
          dataType: "text",
          typeParams: {},
        },
      ],
    });
    expect(sql).toContain("ROADS.NAME AS NAME");
    expect(sql).not.toContain("TRNSLTR");
  });
});
