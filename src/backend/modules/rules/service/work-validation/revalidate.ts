/**
 * Run the validation engine over work rows and store the results: some rows
 * after an edit, or the whole table (the "validate" run).
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import {
  countWorkDuplicates,
  countStagingRows,
  listInvalidWkt,
  listRawRowsByIds,
  listWorkRowIdsWithValues,
  listWorkRowsAfter,
  listWorkRowsByIds,
  listWorkValidationIssues,
  setWorkValidationIssues,
  type RawColumnRef,
  type WorkRow,
} from "@/core/physical";
import {
  snapshotTrees,
  type StandardSnapshot,
  type TableTree,
} from "@/modules/standards/public";

import type { ValidationIssue } from "./types";
import {
  checksFingerprint,
  compilePlan,
  evaluateRow,
  geometryValues,
  uniqueChecks,
  type DuplicateLookup,
  type RowToCheck,
  type ValidationCheck,
  type ValidationPlan,
} from "./evaluate";

/** Rows read and written per round trip of a whole-table run. */
const VALIDATE_BATCH_ROWS = 5_000;

type WorkScope = {
  snapshot: StandardSnapshot;
  workTable: string;
  /** Work columns to read: every field a check or a condition may name. */
  fieldKeys: readonly string[];
  /** The Dataset's raw table and columns: a condition may read a raw column. */
  raw: { rawTable: string; columns: readonly RawColumnRef[] };
};

type TreesById = ReadonlyMap<string, TableTree>;

/** Each target table's hierarchy, by id: a dead-end level is not "required". */
function treesOf(snapshot: StandardSnapshot): TreesById {
  return new Map(
    snapshotTrees(snapshot).trees.map((tree) => [tree.tableId, tree]),
  );
}

function checkKey(check: Pick<ValidationCheck, "tableId" | "fieldKey">) {
  return `${check.tableId ?? ""}\u0000${check.fieldKey}`;
}

/** Duplicate counts per unique check, looked up by trimmed value. */
function lookupFrom(counts: Map<string, Map<string, number>>): DuplicateLookup {
  return (check, value) => counts.get(checkKey(check))?.get(value) ?? 1;
}

function trimmedValues(
  rows: readonly WorkRow[],
  check: ValidationCheck,
): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    if ((row.target_table_id ?? null) !== check.tableId) continue;
    const value = (row.fields[check.fieldKey] ?? "").trim();
    if (value) values.add(value);
  }
  return [...values];
}

/** The values a row was flagged as a duplicate of, before this edit. */
function previousDuplicates(
  previous: Map<string, unknown[]>,
  check: ValidationCheck,
): string[] {
  const values: string[] = [];
  for (const issues of previous.values()) {
    for (const issue of issues as Partial<ValidationIssue>[]) {
      if (
        issue.reason === "duplicate" &&
        issue.field === check.fieldKey &&
        typeof issue.value === "string"
      ) {
        values.push(issue.value);
      }
    }
  }
  return values;
}

/**
 * The rows sharing a value with the edited ones under a unique check — the
 * new value (they become duplicates) and the old one (they may stop being).
 */
async function uniquePeers(input: {
  workTable: string;
  checks: readonly ValidationCheck[];
  rows: readonly WorkRow[];
  previous: Map<string, unknown[]>;
}): Promise<string[]> {
  const ids = new Set<string>();
  for (const check of input.checks) {
    const values = [
      ...new Set([
        ...trimmedValues(input.rows, check),
        ...previousDuplicates(input.previous, check),
      ]),
    ];
    const peers = await listWorkRowIdsWithValues({
      workTable: input.workTable,
      column: check.fieldKey,
      targetTableId: check.tableId,
      values,
    });
    for (const id of peers) ids.add(id);
  }
  return [...ids];
}

async function duplicateCounts(input: {
  workTable: string;
  checks: readonly ValidationCheck[];
  rows: readonly WorkRow[] | null;
}): Promise<DuplicateLookup> {
  const counts = new Map<string, Map<string, number>>();
  for (const check of input.checks) {
    counts.set(
      checkKey(check),
      await countWorkDuplicates({
        workTable: input.workTable,
        column: check.fieldKey,
        targetTableId: check.tableId,
        values: input.rows === null ? null : trimmedValues(input.rows, check),
      }),
    );
  }
  return lookupFrom(counts);
}

/** The raw columns the plan's conditions read (`raw:<source name>`). */
function rawColumnsRead(
  plan: ValidationPlan,
  raw: WorkScope["raw"],
): RawColumnRef[] {
  const names = new Set<string>();
  const conditions = [
    ...[...plan.checks.values()].flat().map((check) => check.conditions),
    ...plan.routes.map((route) => route.conditions),
  ];
  for (const atom of conditions.flat()) {
    if (atom.on.startsWith("raw:")) names.add(atom.on.slice("raw:".length));
  }
  return raw.columns.filter((column) => names.has(column.source_name));
}

/** The rows with the raw values their conditions read. */
async function withRaw(
  rows: readonly WorkRow[],
  input: { scope: WorkScope; columns: readonly RawColumnRef[] },
): Promise<RowToCheck[]> {
  const { raw } = input.scope;
  if (input.columns.length === 0 || rows.length === 0) return [...rows];
  const rawRows = await listRawRowsByIds({
    rawTable: raw.rawTable,
    columns: input.columns,
    marioIds: [...new Set(rows.map((row) => row.mario_id))],
    withGeometry: false,
  });
  const byId = new Map(rawRows.map((row) => [row.mario_id, row.fields]));
  return rows.map((row) => ({ ...row, raw: byId.get(row.mario_id) ?? {} }));
}

async function store(input: {
  scope: WorkScope;
  plan: ValidationPlan;
  trees: TreesById;
  rows: readonly WorkRow[];
  duplicates: DuplicateLookup;
}): Promise<Map<string, ValidationIssue[] | null>> {
  const results = new Map<string, ValidationIssue[] | null>();
  const rows = await withRaw(input.rows, {
    scope: input.scope,
    columns: rawColumnsRead(input.plan, input.scope.raw),
  });
  const badGeometries = await listInvalidWkt(
    geometryValues(input.plan, input.rows),
  );
  input.rows.forEach((row, index) => {
    results.set(
      row.row_id,
      evaluateRow({
        plan: input.plan,
        trees: input.trees,
        row: rows[index] ?? row,
        duplicates: input.duplicates,
        badGeometries,
      }),
    );
  });
  await setWorkValidationIssues({
    workTable: input.scope.workTable,
    entries: [...results].map(([rowId, issues]) => ({ rowId, issues })),
  });
  return results;
}

/**
 * Check some rows after they changed, store the results, and return them.
 * Rows that share a value with them under a "unique" check are re-checked
 * too, since the edit can make or end a duplicate there.
 */
export async function revalidateWorkRows(
  input: WorkScope & { rowIds: readonly string[] },
): Promise<Map<string, ValidationIssue[] | null>> {
  const plan = compilePlan(input.snapshot, input.fieldKeys);
  const trees = treesOf(input.snapshot);
  const results = new Map<string, ValidationIssue[] | null>();
  for (let i = 0; i < input.rowIds.length; i += VALIDATE_BATCH_ROWS) {
    const chunk = await revalidateChunk({
      ...input,
      plan,
      trees,
      rowIds: input.rowIds.slice(i, i + VALIDATE_BATCH_ROWS),
    });
    for (const [id, issues] of chunk) results.set(id, issues);
  }
  return results;
}

async function revalidateChunk(
  input: WorkScope & {
    plan: ValidationPlan;
    trees: TreesById;
    rowIds: readonly string[];
  },
): Promise<Map<string, ValidationIssue[] | null>> {
  const { plan } = input;
  const read = (rowIds: readonly string[]) =>
    listWorkRowsByIds({
      workTable: input.workTable,
      fieldKeys: input.fieldKeys,
      rowIds,
    });
  const edited = await read(input.rowIds);
  const unique = uniqueChecks(plan.checks);
  let rows = edited;
  if (unique.length > 0) {
    const previous = await listWorkValidationIssues({
      workTable: input.workTable,
      rowIds: input.rowIds,
    });
    const known = new Set(edited.map((row) => row.row_id));
    const peerIds = (
      await uniquePeers({
        workTable: input.workTable,
        checks: unique,
        rows: edited,
        previous,
      })
    ).filter((id) => !known.has(id));
    rows = [...edited, ...(await read(peerIds))];
  }
  const duplicates = await duplicateCounts({
    workTable: input.workTable,
    checks: unique,
    rows,
  });
  const results = await store({
    scope: input,
    plan,
    trees: input.trees,
    rows,
    duplicates,
  });
  return new Map(input.rowIds.map((id) => [id, results.get(id) ?? null]));
}

/**
 * Rows that hold one of this row's values under a unique check of its table
 * (or of the unassigned rows), the row itself included if it still exists.
 * Used after a row is deleted: its duplicates may stop being duplicates.
 */
export async function listUniquePeers(input: {
  snapshot: StandardSnapshot;
  workTable: string;
  row: WorkRow;
}): Promise<string[]> {
  const tableId = input.row.target_table_id ?? null;
  const checks = uniqueChecks(compilePlan(input.snapshot).checks).filter(
    (check) => check.tableId === tableId,
  );
  if (checks.length === 0) return [];
  return uniquePeers({
    workTable: input.workTable,
    checks,
    rows: [input.row],
    previous: new Map(),
  });
}

export type ValidationRunResult = {
  kind: "validate";
  /** {@link checksFingerprint} of the rules this run checked against. */
  fingerprint: string;
  checked: number;
  errors: number;
  warnings: number;
  valid: number;
  unassigned: number;
};

function tally(
  result: ValidationRunResult,
  issues: ValidationIssue[] | null,
): void {
  result.checked += 1;
  if (issues === null) result.unassigned += 1;
  else if (issues.some((issue) => issue.severity === "error")) {
    result.errors += 1;
  } else if (issues.length > 0) result.warnings += 1;
  else result.valid += 1;
}

/** Check every row of a work table (the "validate" run). */
export async function validateWorkTable(
  input: WorkScope & {
    checkpoint?: (progress: number) => Promise<void>;
    /** Each batch once its results are stored (the rows' status follows them). */
    onBatch?: (
      rows: readonly WorkRow[],
      results: ReadonlyMap<string, ValidationIssue[] | null>,
    ) => Promise<void>;
  },
): Promise<ValidationRunResult> {
  const plan = compilePlan(input.snapshot, input.fieldKeys);
  const trees = treesOf(input.snapshot);
  const duplicates = await duplicateCounts({
    workTable: input.workTable,
    checks: uniqueChecks(plan.checks),
    rows: null,
  });
  const total = await countStagingRows(input.workTable);
  const result: ValidationRunResult = {
    kind: "validate",
    fingerprint: checksFingerprint(input.snapshot),
    checked: 0,
    errors: 0,
    warnings: 0,
    valid: 0,
    unassigned: 0,
  };
  let afterRowId: string | null = null;
  for (;;) {
    const rows: WorkRow[] = await listWorkRowsAfter({
      workTable: input.workTable,
      fieldKeys: input.fieldKeys,
      afterRowId,
      limit: VALIDATE_BATCH_ROWS,
    });
    const results = await store({
      scope: input,
      plan,
      trees,
      rows,
      duplicates,
    });
    await input.onBatch?.(rows, results);
    for (const issues of results.values()) tally(result, issues);
    await input.checkpoint?.(
      total > 0 ? Math.min(100, (result.checked / total) * 100) : 100,
    );
    if (rows.length < VALIDATE_BATCH_ROWS) return result;
    afterRowId = rows.at(-1)?.row_id ?? null;
  }
}
