import type { TableFieldNode, TableFieldValue } from "../api/hierarchy-api";
import type { TableField } from "../api/table-fields-api";

/** Ids of every field below `fieldId` in the parent chain (children, grandchildren, …). */
export function fieldDescendantIds(
  fields: readonly TableField[],
  fieldId: string,
): Set<string> {
  const descendants = new Set<string>();
  const pending = [fieldId];
  while (pending.length > 0) {
    const current = pending.pop();
    for (const field of fields) {
      if (field.parent_field_id === current && !descendants.has(field.id)) {
        descendants.add(field.id);
        pending.push(field.id);
      }
    }
  }
  return descendants;
}

/**
 * Fields that may become `field`'s parent: `options` fields of the same table,
 * excluding the field itself and its descendants (no cycles). The server re-checks.
 */
export function parentFieldCandidates(
  fields: readonly TableField[],
  field: TableField,
): TableField[] {
  const blocked = fieldDescendantIds(fields, field.id);
  return fields.filter(
    (candidate) =>
      candidate.catalog_table_id === field.catalog_table_id &&
      candidate.fill_mode === "options" &&
      candidate.id !== field.id &&
      !blocked.has(candidate.id),
  );
}

/** Parent chain of a field from the root down to the field itself. */
export function fieldChain(
  fields: readonly TableField[],
  fieldId: string,
): TableField[] {
  const byId = new Map(fields.map((field) => [field.id, field]));
  const chain: TableField[] = [];
  const seen = new Set<string>();
  let current = byId.get(fieldId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.parent_field_id
      ? byId.get(current.parent_field_id)
      : undefined;
  }
  return chain;
}

export type NodeWithValue = {
  node: TableFieldNode;
  value: TableFieldValue | undefined;
};

/** The children of one parent node (or the floating / root nodes when `parentNode` is null). */
export type ParentGroup = {
  parentNode: TableFieldNode | null;
  parentValue: TableFieldValue | undefined;
  children: NodeWithValue[];
};

function bySortOrder(left: TableFieldNode, right: TableFieldNode): number {
  return left.sort_order - right.sort_order;
}

/**
 * Nodes of one field grouped by their parent node. A node's `parent_node_id` points at a node
 * of the PARENT field, so the tree across the chain is walked one field at a time. Every parent
 * node is listed (even without children, so children can be added); nodes without a parent come
 * last — for a child field those are the floating values (valid only while the parent is empty).
 */
export function groupNodesByParent(input: {
  nodes: readonly TableFieldNode[];
  values: readonly TableFieldValue[];
  parentNodes: readonly TableFieldNode[];
  parentValues: readonly TableFieldValue[];
}): ParentGroup[] {
  const valueById = new Map(input.values.map((value) => [value.id, value]));
  const parentValueById = new Map(
    input.parentValues.map((value) => [value.id, value]),
  );
  const withValue = (node: TableFieldNode): NodeWithValue => ({
    node,
    value: valueById.get(node.value_id),
  });
  const groups: ParentGroup[] = [...input.parentNodes]
    .sort(bySortOrder)
    .map((parentNode) => ({
      parentNode,
      parentValue: parentValueById.get(parentNode.value_id),
      children: input.nodes
        .filter((node) => node.parent_node_id === parentNode.id)
        .sort(bySortOrder)
        .map(withValue),
    }));
  const orphans = input.nodes
    .filter((node) => node.parent_node_id === null)
    .sort(bySortOrder)
    .map(withValue);
  if (orphans.length > 0 || input.parentNodes.length === 0) {
    groups.push({
      parentNode: null,
      parentValue: undefined,
      children: orphans,
    });
  }
  return groups;
}

/**
 * Floating value: a node of a field that has a parent field but no parent node.
 * Valid only while the parent field is empty (server rule L6).
 */
export function isFloatingNode(
  node: TableFieldNode,
  field: Pick<TableField, "parent_field_id">,
): boolean {
  return field.parent_field_id !== null && node.parent_node_id === null;
}

/**
 * Dropdown values of a field given the chosen value of its parent field.
 * No parent value → every value of the field; otherwise only values whose node
 * sits under a parent node holding the chosen value (mirrors server `optionsFor`).
 */
export function previewOptions(input: {
  nodes: readonly TableFieldNode[];
  values: readonly TableFieldValue[];
  parentNodes: readonly TableFieldNode[];
  parentValueId: string | null;
}): TableFieldValue[] {
  const { nodes, values, parentNodes, parentValueId } = input;
  const parentNodeIds = new Set(
    parentNodes
      .filter((node) => node.value_id === parentValueId)
      .map((node) => node.id),
  );
  const visible =
    parentValueId === null
      ? nodes
      : nodes.filter(
          (node) =>
            node.parent_node_id !== null &&
            parentNodeIds.has(node.parent_node_id),
        );
  const valueById = new Map(values.map((value) => [value.id, value]));
  const seen = new Set<string>();
  const result: TableFieldValue[] = [];
  for (const node of [...visible].sort(bySortOrder)) {
    const value = valueById.get(node.value_id);
    if (value && !seen.has(value.id)) {
      seen.add(value.id);
      result.push(value);
    }
  }
  return result;
}
