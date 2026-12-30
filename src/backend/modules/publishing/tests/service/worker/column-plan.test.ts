import { describe, expect, it } from "vitest";

import type { FeatureClassStructure, TargetColumn } from "@/core/oracle";

import {
  planColumns,
  type PublishField,
} from "../../../service/worker/column-plan";

const field = (
  physicalName: string,
  dataType: PublishField["dataType"],
  overrides: Partial<PublishField> = {},
): PublishField => ({
  physicalName,
  dataType,
  typeParams: {},
  isId: false,
  ...overrides,
});

const column = (
  name: string,
  dataType: string,
  overrides: Partial<TargetColumn> = {},
): TargetColumn => ({
  name,
  dataType,
  charLength: null,
  scale: null,
  isNullable: true,
  hasDefault: false,
  ...overrides,
});

const FIELDS = [
  field("roads_id", "guid", { isId: true }),
  field("title", "text"),
  field("length", "double"),
  field("shape_wkt", "wkt", { typeParams: { geometry_type: "any" } }),
];

function structure(
  overrides: Partial<FeatureClassStructure> = {},
): FeatureClassStructure {
  return {
    columns: [
      column("OBJECTID", "NUMBER", { isNullable: false }),
      column("ENTITY_ID", "NVARCHAR2", { charLength: 255 }),
      column("TITLE", "NCLOB"),
      column("LENGTH", "NUMBER", { scale: 8 }),
      column("SHAPE", "ST_GEOMETRY"),
    ],
    rowIdColumn: "OBJECTID",
    shape: { column: "SHAPE", srid: 300001, coordinateSystemId: 4326 },
    hasUniqueEntityId: true,
    isVersioned: false,
    isArchived: false,
    behavior: {
      hasDomains: false,
      hasSubtypes: false,
      hasRelationships: false,
      hasAttributeRules: false,
    },
    tracking: null,
    ...overrides,
  };
}

const plan = (
  overrides: Partial<FeatureClassStructure> = {},
  fields = FIELDS,
  isEmptyKind = false,
) => planColumns({ fields, structure: structure(overrides), isEmptyKind });

/** The structure with one column replaced, or added. */
const withColumn = (changed: TargetColumn) => ({
  columns: [
    ...structure().columns.filter((each) => each.name !== changed.name),
    changed,
  ],
});

describe("planColumns", () => {
  it("maps the id to ENTITY_ID and the others by name, without the shape", () => {
    const { columns, problems } = plan();

    expect(problems).toEqual([]);
    expect(columns.map((each) => each.insert)).toEqual([
      { name: "ENTITY_ID", kind: "text" },
      { name: "TITLE", kind: "text" },
      { name: "LENGTH", kind: "number" },
    ]);
  });

  it.each<[string, Partial<FeatureClassStructure>, string]>([
    ["unregistered", { rowIdColumn: null }, "not registered"],
    ["versioned", { isVersioned: true }, "versioned"],
    ["archived", { isArchived: true }, "archiving"],
    ["undefined", { behavior: null }, "no definition"],
    ["no unique id", { hasUniqueEntityId: false }, "no unique index"],
    ["no shape", { shape: null }, "no ST_GEOMETRY"],
    [
      "another coordinate system",
      { shape: { column: "SHAPE", srid: 2, coordinateSystemId: 2039 } },
      "coordinate system is 2039",
    ],
    ["missing column", { columns: structure().columns.slice(0, 3) }, "LENGTH"],
    ["wrong type", withColumn(column("TITLE", "NUMBER")), "TITLE is NUMBER"],
    [
      "integer column for a double",
      withColumn(column("LENGTH", "NUMBER", { scale: 0 })),
      "does not hold double",
    ],
    [
      "short id column",
      withColumn(column("ENTITY_ID", "NVARCHAR2", { charLength: 36 })),
      "the row's id",
    ],
    [
      "required column nobody fills",
      withColumn(column("OTHER", "NUMBER", { isNullable: false })),
      "OTHER must have a value",
    ],
  ])("reports: %s", (_name, overrides, problem) => {
    expect(plan(overrides).problems.join("; ")).toContain(problem);
  });

  it("reports every behavior SQL would bypass", () => {
    const behavior = {
      hasDomains: true,
      hasSubtypes: true,
      hasRelationships: true,
      hasAttributeRules: true,
    };

    expect(plan({ behavior }).problems).toHaveLength(4);
  });

  it("takes a required column that has a default", () => {
    const other = column("OTHER", "NUMBER", {
      isNullable: false,
      hasDefault: true,
    });

    expect(plan(withColumn(other)).problems).toEqual([]);
  });

  it("accepts an Oracle DATE for no field", () => {
    const fields = [...FIELDS, field("seen", "date")];

    expect(plan(withColumn(column("SEEN", "DATE")), fields).problems).toEqual([
      "column SEEN is DATE, which does not hold date",
    ]);
    expect(
      plan(withColumn(column("SEEN", "TIMESTAMP(6)")), fields).problems,
    ).toEqual([]);
  });

  it("expects a plain table for rows without geometry", () => {
    expect(plan({ shape: null }, FIELDS, true).problems).toEqual([]);
    expect(plan({}, FIELDS, true).problems).toEqual([
      "it has a geometry column",
    ]);
  });

  it("fills editor tracking itself, after the row's own date", () => {
    const tracking = {
      isUtc: false,
      createdAt: "CREATED",
      editedAt: "SEEN",
      creator: null,
      editor: "EDITOR",
    };
    const { columns } = plan(
      {
        columns: [
          ...structure().columns,
          column("CREATED", "TIMESTAMP(6)"),
          column("SEEN", "TIMESTAMP(6)"),
          column("EDITOR", "NVARCHAR2", { charLength: 255 }),
        ],
        tracking,
      },
      [...FIELDS, field("seen", "date")],
    );

    expect(columns.slice(3).map((each) => each.insert)).toEqual([
      { name: "SEEN", kind: "timestamp", serverValue: "database_now" },
      { name: "CREATED", kind: "server", serverValue: "database_now" },
      { name: "EDITOR", kind: "server", serverValue: "session_user" },
    ]);
  });
});
