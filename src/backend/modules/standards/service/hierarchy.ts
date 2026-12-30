/**
 * Pure hierarchy helpers: optionsFor, applyChange, multi-table union, cycle DFS.
 */

import "server-only";

export type HierarchyEdge = {
  fieldKey: string;
  code: string;
  /** Empty when the node is floating or the field is a root. */
  parentFieldKey: string;
  parentCode: string;
  sortOrder: number;
};

export type FieldLink = {
  fieldKey: string;
  parentFieldKey: string | null;
};

export type TableTree = {
  tableId: string;
  fields: readonly FieldLink[];
  edges: readonly HierarchyEdge[];
};

export type HierarchyChange = {
  values: Record<string, string>;
  needsParent: string[];
};

export type UnionOption = {
  code: string;
  presentInTableIds: string[];
};

const uniq = (xs: string[]): string[] => [...new Set(xs)];

function parentOf(fields: readonly FieldLink[], fieldKey: string): string {
  const parent = fields.find((f) => f.fieldKey === fieldKey)?.parentFieldKey;
  if (!parent) return "";
  return fields.some((f) => f.fieldKey === parent) ? parent : "";
}

function childrenOf(fields: readonly FieldLink[], fieldKey: string): string[] {
  return fields
    .filter((f) => parentOf(fields, f.fieldKey) === fieldKey)
    .map((f) => f.fieldKey);
}

function edgesFor(
  edges: readonly HierarchyEdge[],
  fieldKey: string,
): HierarchyEdge[] {
  return edges
    .filter((e) => e.fieldKey === fieldKey)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Dropdown codes for a field, optionally narrowed by the row's parent code. */
export function optionsFor(
  edges: readonly HierarchyEdge[],
  fieldKey: string,
  parentCode = "",
): string[] {
  const mine = edgesFor(edges, fieldKey);
  const filtered = parentCode
    ? mine.filter((e) => e.parentCode === parentCode)
    : mine;
  return uniq(filtered.map((e) => e.code));
}

/**
 * Dropdown codes for a field under the row's ancestors: its parent's value
 * narrows it as in `optionsFor`; when the parent is empty, the nearest ancestor
 * that has a value narrows it through the levels between (a grandfather allows
 * the children of each father under it). With no ancestor set, every code.
 */
export function optionsUnderAncestors(input: {
  tree: Pick<TableTree, "fields" | "edges">;
  fieldKey: string;
  values: Record<string, string>;
}): string[] {
  const { tree, values } = input;
  const allowedOf = (fieldKey: string, depth: number): string[] | null => {
    const father = parentOf(tree.fields, fieldKey);
    // A cycle cannot be deeper than the table has fields.
    if (!father || depth > tree.fields.length) return null;
    const fatherCode = values[father] ?? "";
    if (fatherCode) return [fatherCode];
    const fathers = allowedOf(father, depth + 1);
    return fathers === null
      ? null
      : uniq(fathers.flatMap((code) => optionsFor(tree.edges, father, code)));
  };
  const fathers = allowedOf(input.fieldKey, 0);
  if (fathers === null) return optionsFor(tree.edges, input.fieldKey);
  return uniq(
    fathers.flatMap((code) => optionsFor(tree.edges, input.fieldKey, code)),
  );
}

/** Parent codes a child code can sit under (excludes floating edges). */
export function parentsOfValue(
  edges: readonly HierarchyEdge[],
  fieldKey: string,
  code: string,
): string[] {
  return uniq(
    edgesFor(edges, fieldKey)
      .filter((e) => e.code === code && e.parentCode)
      .map((e) => e.parentCode),
  );
}

/**
 * Whether `code` of `fieldKey` can sit under the value the row already has in
 * the field above it. An empty field above accepts anything.
 */
function fitsRowAbove(input: {
  edges: readonly HierarchyEdge[];
  fields: readonly FieldLink[];
  fieldKey: string;
  code: string;
  values: Record<string, string>;
}): boolean {
  const above = parentOf(input.fields, input.fieldKey);
  const aboveCode = above ? (input.values[above] ?? "") : "";
  if (!aboveCode) return true;
  return parentsOfValue(input.edges, input.fieldKey, input.code).includes(
    aboveCode,
  );
}

/**
 * The father to keep for `val`: the row's own when it fits; else the only
 * candidate that fits the grandfather the row already has (a code under two
 * fathers resolves by the level above it); else the only candidate at all.
 */
function pickFather(input: {
  edges: readonly HierarchyEdge[];
  fields: readonly FieldLink[];
  father: string;
  candidates: string[];
  values: Record<string, string>;
}): string {
  const { edges, fields, father, candidates, values } = input;
  const currentFather = values[father] ?? "";
  if (candidates.includes(currentFather)) return currentFather;
  const fitting = candidates.filter((candidate) =>
    fitsRowAbove({ edges, fields, fieldKey: father, code: candidate, values }),
  );
  if (fitting.length === 1) return fitting[0] ?? "";
  return candidates.length === 1 ? (candidates[0] ?? "") : "";
}

function fillAncestors(input: {
  edges: readonly HierarchyEdge[];
  fields: readonly FieldLink[];
  fieldKey: string;
  code: string;
  values: Record<string, string>;
  needsParent: string[];
}): void {
  const { edges, fields, fieldKey, code, values, needsParent } = input;
  let col = fieldKey;
  let val = code;
  while (val) {
    const father = parentOf(fields, col);
    if (!father) break;
    const candidates = parentsOfValue(edges, col, val);
    const keep = pickFather({ edges, fields, father, candidates, values });
    if (!keep) {
      if (candidates.length > 1) needsParent.push(father);
      if (candidates.length <= 1) {
        values[father] = values[father] ?? "";
      } else {
        values[father] = "";
      }
      break;
    }
    values[father] = keep;
    col = father;
    val = keep;
  }
}

function clearInvalidDescendants(input: {
  edges: readonly HierarchyEdge[];
  fields: readonly FieldLink[];
  fieldKey: string;
  values: Record<string, string>;
}): void {
  const { edges, fields, fieldKey, values } = input;
  const clear = (parentCol: string): void => {
    for (const child of childrenOf(fields, parentCol)) {
      const childVal = values[child];
      if (
        childVal &&
        !parentsOfValue(edges, child, childVal).includes(
          values[parentCol] ?? "",
        )
      ) {
        values[child] = "";
      }
      clear(child);
    }
  };
  clear(fieldKey);
}

/**
 * Apply a cell change: fill unique ancestors, clear invalid descendants.
 * Floating children are valid only when the parent cell is empty — enforced
 * by callers / validation; clearing a parent also clears children here.
 */
export function applyChange(input: {
  edges: readonly HierarchyEdge[];
  fields: readonly FieldLink[];
  fieldKey: string;
  code: string;
  current: Record<string, string>;
}): HierarchyChange {
  const { edges, fields, fieldKey, code, current } = input;
  const values: Record<string, string> = { ...current, [fieldKey]: code };
  const needsParent: string[] = [];
  fillAncestors({ edges, fields, fieldKey, code, values, needsParent });
  clearInvalidDescendants({ edges, fields, fieldKey, values });
  return { values, needsParent };
}

/** Union of per-table optionsFor results across all target tables. */
export function optionsForUnion(
  fieldKey: string,
  parents: Record<string, string>,
  trees: readonly TableTree[],
): UnionOption[] {
  const byCode = new Map<string, string[]>();
  for (const tree of trees) {
    if (!tree.fields.some((f) => f.fieldKey === fieldKey)) continue;
    const codes = optionsUnderAncestors({ tree, fieldKey, values: parents });
    for (const code of codes) {
      const list = byCode.get(code) ?? [];
      list.push(tree.tableId);
      byCode.set(code, list);
    }
  }
  return [...byCode.entries()].map(([code, presentInTableIds]) => ({
    code,
    presentInTableIds,
  }));
}

function mergeUnionKeyValues(input: {
  key: string;
  current: Record<string, string>;
  perTable: HierarchyChange[];
  values: Record<string, string>;
  needsParent: string[];
}): void {
  const { key, current, perTable, values, needsParent } = input;
  const candidates = uniq(
    perTable
      .map((r) => r.values[key] ?? "")
      .filter((v) => v !== "" && v !== (current[key] ?? "")),
  );
  const kept = uniq(perTable.map((r) => r.values[key] ?? "").filter(Boolean));

  if (kept.length === 1) {
    const only = kept[0];
    if (only !== undefined) values[key] = only;
    return;
  }
  if (kept.length > 1) {
    const stillCurrent = kept.includes(current[key] ?? "")
      ? (current[key] ?? "")
      : "";
    values[key] = stillCurrent;
    if (!stillCurrent && candidates.length > 0) {
      needsParent.push(key);
    }
    return;
  }
  const hasKeepsCurrent = perTable.some(
    (r) => (r.values[key] ?? "") === (current[key] ?? "") && current[key],
  );
  if (!hasKeepsCurrent) {
    values[key] = "";
  }
}

function isChildValidInTree(input: {
  tree: TableTree;
  child: string;
  childVal: string;
  values: Record<string, string>;
}): boolean {
  const { tree, child, childVal, values } = input;
  if (!tree.fields.some((f) => f.fieldKey === child)) return false;
  const parentCode = values[parentOf(tree.fields, child)] ?? "";
  if (!parentCode) {
    return edgesFor(tree.edges, child).some(
      (e) => e.code === childVal && !e.parentCode,
    );
  }
  return parentsOfValue(tree.edges, child, childVal).includes(parentCode);
}

function unionClearInvalidChildren(
  relevant: TableTree[],
  fieldKey: string,
  values: Record<string, string>,
): void {
  for (const tree of relevant) {
    const clearIfInvalidEverywhere = (parentCol: string): void => {
      for (const child of childrenOf(tree.fields, parentCol)) {
        const childVal = values[child];
        if (!childVal) {
          clearIfInvalidEverywhere(child);
          continue;
        }
        const isOkSomewhere = relevant.some((t) =>
          isChildValidInTree({ tree: t, child, childVal, values }),
        );
        if (!isOkSomewhere) values[child] = "";
        clearIfInvalidEverywhere(child);
      }
    };
    clearIfInvalidEverywhere(fieldKey);
  }
}

/**
 * Apply change across a union of trees:
 * - parent fill only when a single candidate across all tables
 * - clear child only if no table still accepts the pair
 */
export function applyChangeUnion(input: {
  fieldKey: string;
  code: string;
  current: Record<string, string>;
  trees: readonly TableTree[];
}): HierarchyChange {
  const { fieldKey, code, current, trees } = input;
  const relevant = trees.filter((t) =>
    t.fields.some((f) => f.fieldKey === fieldKey),
  );
  if (relevant.length === 0) {
    return { values: { ...current, [fieldKey]: code }, needsParent: [] };
  }

  const perTable = relevant.map((t) =>
    applyChange({
      edges: t.edges,
      fields: t.fields,
      fieldKey,
      code,
      current,
    }),
  );

  const values: Record<string, string> = { ...current, [fieldKey]: code };
  const needsParent: string[] = [];

  const allKeys = new Set<string>();
  for (const r of perTable) {
    for (const k of Object.keys(r.values)) allKeys.add(k);
  }

  for (const key of allKeys) {
    if (key === fieldKey) continue;
    mergeUnionKeyValues({ key, current, perTable, values, needsParent });
  }

  for (const r of perTable) {
    for (const p of r.needsParent) {
      if (!needsParent.includes(p)) needsParent.push(p);
    }
  }

  unionClearInvalidChildren(relevant, fieldKey, values);

  return { values, needsParent };
}

export { sanitizeAssignedPath } from "./hierarchy-sanitize-path";

export { assertNoFieldCycle } from "./hierarchy-cycle";
