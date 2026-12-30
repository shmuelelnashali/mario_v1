import "server-only";

import { updateWorkRows, type WorkRowUpdate } from "@/core/physical";
import { snapshotTrees } from "@/modules/standards/public";

import { conditionRow } from "../condition-row";
import {
  forEachRowBatch,
  loadRunContext,
  type BatchRow,
  type RunContext,
  type RunRowsInput,
} from "./context";
import * as repository from "../../repository";
import { tryApplyFill, type FillRowState } from "./fill-apply";
import { buildFillPlan, valueLabelsOf, type FillPlan } from "./fill-allowed";

function buildPlan(ctx: RunContext): FillPlan {
  const treeById = new Map(
    snapshotTrees(ctx.snapshot).trees.map((t) => [t.tableId, t]),
  );
  return buildFillPlan(
    ctx.tables.map(
      (table) =>
        treeById.get(table.id) ?? { tableId: table.id, fields: [], edges: [] },
    ),
    valueLabelsOf(ctx.snapshot),
  );
}

/**
 * Work columns mapped by hand from a raw column, by target table; under ""
 * (a row with no table yet) those mapped for any table. A column fill for
 * every table writes the unassigned rows too, and a suggestion must not
 * overwrite that; a row that joins a table with no mapping gets it then.
 */
type HandMapped = ReadonlyMap<string, ReadonlySet<string>>;

const NONE_MAPPED: ReadonlySet<string> = new Set();

async function loadHandMapped(datasetId: string): Promise<HandMapped> {
  const byTable = new Map<string, Set<string>>([["", new Set()]]);
  for (const mapping of await repository.listColumnMappings(datasetId)) {
    for (const key of [mapping.catalogTableId, ""]) {
      const fields = byTable.get(key) ?? new Set<string>();
      fields.add(mapping.fieldKey);
      byTable.set(key, fields);
    }
  }
  return byTable;
}

type PlannedUpdate = { update: WorkRowUpdate; written: number };

/** Apply every fill, in order, to one row; returns how many changed it. */
function applyFills(
  ctx: RunContext,
  plan: FillPlan,
  state: FillRowState,
): number {
  let written = 0;
  for (const link of ctx.fills) {
    const field = ctx.tableFieldsById.get(link.table_field_id);
    if (!field) continue;
    const rule = link.rule_id
      ? (ctx.rulesById.get(link.rule_id) ?? null)
      : null;
    if (link.source_kind === "rule" && !rule) continue;
    if (tryApplyFill({ link, rule, field, plan, state })) written += 1;
  }
  return written;
}

function planRow(
  ctx: RunContext,
  plan: FillPlan & { handMapped: HandMapped },
  { work, raw }: BatchRow,
): PlannedUpdate | null {
  if (work.sent_at) return null;
  const state: FillRowState = {
    work,
    row: conditionRow({
      fields: work.fields,
      raw: raw?.fields,
      targetTableId: work.target_table_id,
    }),
    patch: {},
    notes: { ...work.row_notes },
    filled: new Set(),
    handMapped: plan.handMapped.get(work.target_table_id ?? "") ?? NONE_MAPPED,
    notesChanged: false,
  };
  const written = applyFills(ctx, plan, state);
  if (written === 0 && !state.notesChanged) return null;
  return {
    update: {
      rowId: work.row_id,
      patch: state.patch,
      rowNotes: state.notesChanged ? state.notes : undefined,
      expectedRowVersion: work.row_version,
    },
    written,
  };
}

/**
 * Fill the Dataset's work rows from the catalog's active fills, in order:
 * the first fill that writes a field wins. Table-less and assigned rows use
 * the same rules; a value must be allowed for the field in the row's context.
 * A field the Dataset maps by hand for the row's table is never filled.
 */
export async function runFill(
  input: RunRowsInput,
  kind = "fill",
): Promise<Record<string, unknown>> {
  const ctx = await loadRunContext(input);
  const plan = {
    ...buildPlan(ctx),
    handMapped: await loadHandMapped(ctx.datasetId),
  };
  let written = 0;
  let skippedRows = 0;
  await forEachRowBatch(ctx, async (batch) => {
    const planned = batch.flatMap((row) => planRow(ctx, plan, row) ?? []);
    const applied = await updateWorkRows({
      workTable: ctx.workTable,
      updates: planned.map((item) => item.update),
    });
    for (const item of planned) {
      if (applied.has(item.update.rowId)) written += item.written;
    }
    skippedRows += batch.length - applied.size;
  });
  return { written, skipped: skippedRows, kind };
}
