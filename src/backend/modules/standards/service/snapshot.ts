/**
 * Live standard snapshot of a catalog (pure builder, no DB).
 */

import "server-only";

import {
  buildSnapshotRuleSections,
  type SnapshotFieldRule,
  type SnapshotRulesBuildInput,
  type SnapshotRule,
  type SnapshotTableRoute,
} from "./snapshot-extras";

export type {
  SnapshotFieldRule,
  SnapshotRule,
  SnapshotTableRoute,
} from "./snapshot-extras";

export type SnapshotField = {
  table_key: string;
  field_key: string;
  data_type: string;
  type_params: Record<string, unknown>;
  physical_name: string;
  fill_mode: string;
  is_id: boolean;
  sort_order: number;
  parent_field_key: string | null;
  depth: number;
};

export type SnapshotValue = {
  table_key: string;
  field_key: string;
  code: string;
  label_he: string;
  status: string;
};

export type SnapshotNode = {
  table_key: string;
  field_key: string;
  code: string;
  parent_field_key: string | null;
  parent_code: string | null;
  path_codes: string[];
  sort_order: number;
  is_floating: boolean;
};

export type SnapshotTable = {
  table_id: string;
  table_key: string;
  name: string;
};

export type StandardSnapshot = {
  version: 1;
  catalog_id: string;
  tables: SnapshotTable[];
  fields: SnapshotField[];
  values: SnapshotValue[];
  nodes: SnapshotNode[];
  table_routes: SnapshotTableRoute[];
  field_rules: SnapshotFieldRule[];
  rules: SnapshotRule[];
};

export type SnapshotBuildInput = {
  catalogId: string;
  tables: ReadonlyArray<{
    id: string;
    key: string;
    display_name: string;
  }>;
  fields: ReadonlyArray<{
    id: string;
    catalog_table_id: string;
    field_key: string;
    data_type: string;
    type_params: Record<string, unknown>;
    physical_name: string;
    fill_mode: string;
    is_id: boolean;
    sort_order: number;
    parent_field_id: string | null;
    depth: number;
  }>;
  values: ReadonlyArray<{
    id: string;
    table_field_id: string;
    code: string;
    label_he: string;
    status: string;
  }>;
  nodes: ReadonlyArray<{
    id: string;
    table_field_id: string;
    value_id: string;
    parent_field_id: string | null;
    parent_node_id: string | null;
    sort_order: number;
  }>;
  tableRoutes?: SnapshotRulesBuildInput["tableRoutes"];
  fieldRules?: SnapshotRulesBuildInput["fieldRules"];
  rules?: ReadonlyArray<SnapshotRule>;
};

type SnapshotMaps = {
  tableKeyById: Map<string, string>;
  fieldById: Map<string, SnapshotBuildInput["fields"][number]>;
  valueById: Map<string, SnapshotBuildInput["values"][number]>;
  nodeById: Map<string, SnapshotBuildInput["nodes"][number]>;
};

function resolveTableKey(
  field: SnapshotBuildInput["fields"][number] | undefined,
  tableKeyById: Map<string, string>,
): string {
  if (!field) return "";
  return tableKeyById.get(field.catalog_table_id) ?? field.catalog_table_id;
}

function resolveParentCode(
  parentNodeId: string | null,
  maps: SnapshotMaps,
): string | null {
  if (!parentNodeId) return null;
  const parentNode = maps.nodeById.get(parentNodeId);
  if (!parentNode) return null;
  return maps.valueById.get(parentNode.value_id)?.code ?? null;
}

/** Walk parent_node_id chain (stable even when the same code appears under different parents). */
function resolvePathCodes(nodeId: string, maps: SnapshotMaps): string[] {
  const codes: string[] = [];
  const guard = new Set<string>();
  let currentId: string | null = nodeId;
  while (currentId) {
    if (guard.has(currentId)) break;
    guard.add(currentId);
    const current = maps.nodeById.get(currentId);
    if (!current) break;
    const code = maps.valueById.get(current.value_id)?.code;
    if (code) codes.unshift(code);
    if (!current.parent_node_id) break;
    currentId = current.parent_node_id;
  }
  return codes;
}

function mapSnapshotNode(
  n: SnapshotBuildInput["nodes"][number],
  maps: SnapshotMaps,
): SnapshotNode {
  const field = maps.fieldById.get(n.table_field_id);
  const parentField = n.parent_field_id
    ? maps.fieldById.get(n.parent_field_id)
    : undefined;
  return {
    table_key: resolveTableKey(field, maps.tableKeyById),
    field_key: field?.field_key ?? "",
    code: maps.valueById.get(n.value_id)?.code ?? "",
    parent_field_key: parentField?.field_key ?? null,
    parent_code: resolveParentCode(n.parent_node_id, maps),
    path_codes: resolvePathCodes(n.id, maps),
    sort_order: n.sort_order,
    is_floating: Boolean(n.parent_field_id) && !n.parent_node_id,
  };
}

function nodeSortKey(n: SnapshotNode): string {
  return [
    n.table_key,
    n.field_key,
    n.code,
    n.parent_field_key ?? "",
    n.parent_code ?? "",
    n.path_codes.join("\u0001"),
  ].join(".");
}

function buildStandardSnapshot(input: SnapshotBuildInput): StandardSnapshot {
  const tableKeyById = new Map(input.tables.map((t) => [t.id, t.key] as const));
  const fieldById = new Map(input.fields.map((f) => [f.id, f] as const));
  const valueById = new Map(input.values.map((v) => [v.id, v] as const));
  const nodeById = new Map(input.nodes.map((n) => [n.id, n] as const));
  const maps: SnapshotMaps = { tableKeyById, fieldById, valueById, nodeById };

  const tables: SnapshotTable[] = [...input.tables]
    .map((t) => ({
      table_id: t.id,
      table_key: t.key,
      name: t.display_name,
    }))
    .sort((a, b) => a.table_key.localeCompare(b.table_key));

  const fields: SnapshotField[] = [...input.fields]
    .map((f) => {
      const parent = f.parent_field_id
        ? fieldById.get(f.parent_field_id)
        : undefined;
      return {
        table_key: tableKeyById.get(f.catalog_table_id) ?? f.catalog_table_id,
        field_key: f.field_key,
        data_type: f.data_type,
        type_params: f.type_params,
        physical_name: f.physical_name,
        fill_mode: f.fill_mode,
        is_id: f.is_id,
        sort_order: f.sort_order,
        parent_field_key: parent?.field_key ?? null,
        depth: f.depth,
      };
    })
    .sort((a, b) =>
      `${a.table_key}.${a.field_key}`.localeCompare(
        `${b.table_key}.${b.field_key}`,
      ),
    );

  const values: SnapshotValue[] = [...input.values]
    .map((v) => {
      const field = fieldById.get(v.table_field_id);
      return {
        table_key: field
          ? (tableKeyById.get(field.catalog_table_id) ?? field.catalog_table_id)
          : "",
        field_key: field?.field_key ?? "",
        code: v.code,
        label_he: v.label_he,
        status: v.status,
      };
    })
    .sort((a, b) =>
      `${a.table_key}.${a.field_key}.${a.code}`.localeCompare(
        `${b.table_key}.${b.field_key}.${b.code}`,
      ),
    );

  const nodes: SnapshotNode[] = [...input.nodes]
    .map((n) => mapSnapshotNode(n, maps))
    .sort((a, b) => nodeSortKey(a).localeCompare(nodeSortKey(b)));

  const fieldKeyByFieldId = new Map(
    input.fields.map((field) => [field.id, field.field_key] as const),
  );
  const fieldTableIdByFieldId = new Map(
    input.fields.map((field) => [field.id, field.catalog_table_id] as const),
  );
  const ruleSections = buildSnapshotRuleSections({
    tableRoutes: input.tableRoutes ?? [],
    fieldRules: input.fieldRules ?? [],
    rules: input.rules ?? [],
    tableKeyById,
    fieldKeyByFieldId,
    fieldTableIdByFieldId,
  });

  return {
    version: 1,
    catalog_id: input.catalogId,
    tables,
    fields,
    values,
    nodes,
    ...ruleSections,
  };
}

export function buildSnapshot(input: SnapshotBuildInput): StandardSnapshot {
  return buildStandardSnapshot(input);
}
