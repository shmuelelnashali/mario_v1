import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";

import {
  optionsFor,
  optionsForUnion,
  type FieldLink,
  type HierarchyEdge,
  type TableTree,
} from "./hierarchy";
import * as repository from "../repository";
import type { TableFieldNodeRow, TableFieldValueRow } from "../repository";
import {
  assertCanViewCatalog,
  requireActor,
  requireReadableCatalog,
} from "./shared";

export type OptionsResultItem = {
  code: string;
  present_in_table_ids: string[];
};

type HierarchyQuery = {
  field_key: string;
  catalog_table_id?: string;
  parents?: Record<string, string>;
};

function edgeForNode(input: {
  node: TableFieldNodeRow;
  nodes: TableFieldNodeRow[];
  valueById: Map<string, TableFieldValueRow>;
  fieldKeyById: Map<string, string>;
}): HierarchyEdge | null {
  const { node, nodes, valueById, fieldKeyById } = input;
  const value = valueById.get(node.value_id);
  const fieldKey = fieldKeyById.get(node.table_field_id);
  if (!value || !fieldKey) return null;
  const parentFieldKey = node.parent_field_id
    ? (fieldKeyById.get(node.parent_field_id) ?? "")
    : "";
  let parentCode = "";
  if (node.parent_node_id) {
    const parentNode = nodes.find((n) => n.id === node.parent_node_id);
    const parentValue = parentNode
      ? valueById.get(parentNode.value_id)
      : undefined;
    parentCode = parentValue?.code ?? "";
  }
  return {
    fieldKey,
    code: value.code,
    parentFieldKey,
    parentCode,
    sortOrder: node.sort_order,
  };
}

async function buildTableTree(
  tableId: string,
  tableFields: Awaited<ReturnType<typeof repository.listFieldsForCatalog>>,
  fieldKeyById: Map<string, string>,
): Promise<TableTree> {
  const links: FieldLink[] = tableFields.map((f) => ({
    fieldKey: fieldKeyById.get(f.id) ?? f.id,
    parentFieldKey: f.parent_field_id
      ? (fieldKeyById.get(f.parent_field_id) ?? null)
      : null,
  }));

  const fieldIds = tableFields.map((f) => f.id);
  const values = await repository.listValuesForFields(fieldIds);
  const valueById = new Map(values.map((v) => [v.id, v]));
  const nodes = await repository.listNodesForFields(fieldIds);

  const edges: HierarchyEdge[] = [];
  for (const node of nodes) {
    const edge = edgeForNode({ node, nodes, valueById, fieldKeyById });
    if (edge) edges.push(edge);
  }

  return { tableId, fields: links, edges };
}

async function buildTrees(
  fields: Awaited<ReturnType<typeof repository.listFieldsForCatalog>>,
  fieldKeyById: Map<string, string>,
): Promise<TableTree[]> {
  const byTable = new Map<string, typeof fields>();
  for (const f of fields) {
    const list = byTable.get(f.catalog_table_id) ?? [];
    list.push(f);
    byTable.set(f.catalog_table_id, list);
  }

  const trees: TableTree[] = [];
  for (const [tableId, tableFields] of byTable) {
    trees.push(await buildTableTree(tableId, tableFields, fieldKeyById));
  }
  return trees;
}

async function loadFieldKeyById(
  fields: Awaited<ReturnType<typeof repository.listFieldsForCatalog>>,
): Promise<Map<string, string>> {
  const fieldDefIds = [...new Set(fields.map((f) => f.field_definition_id))];
  const keyByDefId = new Map<string, string>();
  for (const id of fieldDefIds) {
    const def = await repository.findFieldDefinitionById(id);
    if (def) keyByDefId.set(id, def.key);
  }
  const fieldKeyById = new Map<string, string>();
  for (const f of fields) {
    const key = keyByDefId.get(f.field_definition_id);
    if (key) fieldKeyById.set(f.id, key);
  }
  return fieldKeyById;
}

function optionsForSingleTable(input: {
  tree: TableTree;
  fieldKey: string;
  parents: Record<string, string> | undefined;
  catalogTableId: string;
}): OptionsResultItem[] {
  const { tree, fieldKey, parents, catalogTableId } = input;
  const father = tree.fields.find(
    (f) => f.fieldKey === fieldKey,
  )?.parentFieldKey;
  const parentCode = father && parents ? (parents[father] ?? "") : "";
  const codes = optionsFor(tree.edges, fieldKey, parentCode);
  return codes.map((code) => ({
    code,
    present_in_table_ids: [catalogTableId],
  }));
}

export async function getHierarchyOptions(
  request: Request,
  input: {
    catalogId: string;
    query: HierarchyQuery;
  },
): Promise<OptionsResultItem[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);

  const fields = await repository.listFieldsForCatalog(input.catalogId);
  const fieldKeyById = await loadFieldKeyById(fields);

  const matchingFields = fields.filter(
    (f) =>
      fieldKeyById.get(f.id) === input.query.field_key &&
      f.fill_mode === "options" &&
      (!input.query.catalog_table_id ||
        f.catalog_table_id === input.query.catalog_table_id),
  );
  if (matchingFields.length === 0) {
    throw new NotFoundError("Options field not found in catalog");
  }

  const trees = await buildTrees(fields, fieldKeyById);

  if (input.query.catalog_table_id) {
    const tree = trees.find((t) => t.tableId === input.query.catalog_table_id);
    if (!tree) throw new NotFoundError("Table not found in catalog");
    return optionsForSingleTable({
      tree,
      fieldKey: input.query.field_key,
      parents: input.query.parents,
      catalogTableId: input.query.catalog_table_id,
    });
  }

  if (!input.query.field_key) {
    throw new ValidationError("field_key is required", [
      { path: "field_key", message: "Required" },
    ]);
  }
  return optionsForUnion(
    input.query.field_key,
    input.query.parents ?? {},
    trees,
  ).map((o) => ({
    code: o.code,
    present_in_table_ids: o.presentInTableIds,
  }));
}
