/**
 * `entity_status` of work rows, kept in step with their validation: every
 * time it is recomputed the rows are checked again first, so "ready" always
 * means "assigned, and no check fails as an error" (standards entityStatus).
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import {
  listWorkRowsByIds,
  setEntityStatus,
  type RawColumnRef,
  type WorkRow,
} from "@/core/physical";
import {
  entityStatus,
  type EntityStatus,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";
import {
  revalidateWorkRows,
  type ValidationIssue,
} from "@/modules/rules/public";

type StatusContext = {
  /** The catalog's standard: the checks the rows are run through. */
  snapshot: StandardSnapshot;
  workTable: string;
  fieldKeys: readonly string[];
  trees: readonly TableTree[];
  /** The Dataset's raw table and columns: conditions may read raw columns. */
  raw: { rawTable: string; columns: readonly RawColumnRef[] };
};

/** What a row was found to be: its failed checks, and the status they give. */
export type RowCheck = {
  issues: ValidationIssue[] | null;
  status: EntityStatus;
};

/**
 * Store the status the rows' validation results give them. For results that
 * were just stored (the "validate" run hands each batch here).
 */
export async function storeEntityStatuses(
  { workTable, trees }: Pick<StatusContext, "workTable" | "trees">,
  rows: readonly WorkRow[],
  results: ReadonlyMap<string, ValidationIssue[] | null>,
): Promise<Map<string, RowCheck>> {
  const treeById = new Map(trees.map((tree) => [tree.tableId, tree]));
  const checked = new Map<string, RowCheck>();
  const idsByStatus = new Map<EntityStatus, string[]>();
  for (const row of rows) {
    const issues = results.get(row.row_id) ?? null;
    const status = entityStatus({
      tree: treeById.get(row.target_table_id ?? ""),
      values: row.fields,
      issues,
    });
    checked.set(row.row_id, { issues, status });
    const ids = idsByStatus.get(status) ?? [];
    ids.push(row.row_id);
    idsByStatus.set(status, ids);
  }
  for (const [status, ids] of idsByStatus) {
    await setEntityStatus({ workTable, status, rowIds: ids });
  }
  return checked;
}

/**
 * Check rows that were just written against the catalog's validation, store
 * the results and the status they give, and return both per row. Reads the
 * rows again, so it sees what was really stored.
 */
export async function refreshEntityStatus(
  input: StatusContext & { rowIds: readonly string[] },
): Promise<Map<string, RowCheck>> {
  const { snapshot, workTable, fieldKeys, rowIds, raw } = input;
  if (rowIds.length === 0) return new Map();
  const results = await revalidateWorkRows({
    snapshot,
    workTable,
    fieldKeys,
    raw,
    rowIds,
  });
  const rows = await listWorkRowsByIds({ workTable, fieldKeys, rowIds });
  return storeEntityStatuses(input, rows, results);
}
