import type { CatalogTable } from "@/entities/catalog";
import {
  collectViewSourceFields,
  isGeometryField,
  viewVersionFieldKeys,
  type CatalogViewVersion,
  type FieldDefinition,
  type TableField,
  type ViewSourceField,
} from "@/entities/standard";

type DataType = TableField["data_type"];

export type ViewLayer = {
  id: string;
  name: string;
  geometryType: string | null;
};

export type ViewField = {
  key: string;
  label: string;
  dataType: DataType | null;
};

export type ViewTypeMismatch = {
  key: string;
  label: string;
  sources: { tableId: string; tableName: string; dataType: DataType }[];
};

function geometryTypeOf(
  sources: readonly ViewSourceField[],
  geometryKey: string,
): string | null {
  const shapes = sources.filter((source) =>
    isGeometryField({ dataType: source.field.data_type }),
  );
  const shape =
    shapes.find((source) => source.key === geometryKey) ?? shapes[0];
  if (!shape) {
    return null;
  }
  const type = shape.field.type_params.geometry_type;
  return typeof type === "string" ? type : "any";
}

export function buildViewDetails(input: {
  version: CatalogViewVersion;
  tables: readonly CatalogTable[];
  tableFields: readonly TableField[];
  definitions: readonly FieldDefinition[];
}): {
  layers: ViewLayer[];
  included: ViewField[];
  excluded: ViewField[];
  mismatches: ViewTypeMismatch[];
} {
  const { version } = input;
  const tableNames = new Map(
    input.tables.map((table) => [table.id, table.display_name]),
  );
  const labels = new Map(
    input.definitions.map((definition) => [
      definition.key,
      definition.label_he,
    ]),
  );
  const sources = collectViewSourceFields({
    tableIds: version.table_ids,
    tableFields: input.tableFields,
    definitions: input.definitions,
  });
  const byKey = new Map<string, ViewSourceField[]>();
  for (const source of sources) {
    byKey.set(source.key, [...(byKey.get(source.key) ?? []), source]);
  }
  const selectedKeys = viewVersionFieldKeys(version);

  const included = selectedKeys.map((key) => ({
    key,
    label: labels.get(key) ?? key,
    dataType: byKey.get(key)?.[0]?.field.data_type ?? null,
  }));
  const excluded = [...byKey.values()].flatMap(([first]) =>
    first && !selectedKeys.includes(first.key)
      ? [
          {
            key: first.key,
            label: first.label,
            dataType: first.field.data_type,
          },
        ]
      : [],
  );
  const mismatches = included.flatMap((field) => {
    const found = byKey.get(field.key) ?? [];
    const types = new Set(found.map((source) => source.field.data_type));
    if (types.size < 2) {
      return [];
    }
    return [
      {
        key: field.key,
        label: field.label,
        sources: found.map((source) => ({
          tableId: source.tableId,
          tableName: tableNames.get(source.tableId) ?? source.tableId,
          dataType: source.field.data_type,
        })),
      },
    ];
  });

  return {
    layers: version.table_ids.map((id) => ({
      id,
      name: tableNames.get(id) ?? id,
      geometryType: geometryTypeOf(
        sources.filter((source) => source.tableId === id),
        version.geometry_field_key,
      ),
    })),
    included,
    excluded,
    mismatches,
  };
}
