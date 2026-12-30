import "server-only";

import { updateWorkRows } from "@/core/physical";
import { evaluateConditions } from "@/modules/catalog/public";
import { loadDatasetTrees, planTargetChange } from "@/modules/datasets/public";
import { canAssignTable } from "@/modules/standards/public";

import { conditionRow } from "../condition-row";
import { forEachRowBatch, loadRunContext, type RunRowsInput } from "./context";
import { runFill } from "./fill-run";

/**
 * Route unassigned, unsent rows to a target table: the first active route
 * (by rank) whose conditions match wins. Fills run afterwards for the new rows.
 */
export async function runTableRouting(
  input: RunRowsInput,
): Promise<Record<string, unknown>> {
  const ctx = await loadRunContext(input);
  const { trees, identityByTable, fieldMetas } = loadDatasetTrees(ctx.snapshot);
  const routes = ctx.routes.filter((route) =>
    canAssignTable(identityByTable, route.catalog_table_id, ctx.fieldKeys),
  );

  let assigned = 0;
  let skipped = 0;
  await forEachRowBatch(ctx, async (batch) => {
    const updates = batch.flatMap(({ work, raw }) => {
      if (work.sent_at || work.target_table_id) return [];
      const row = conditionRow({
        fields: work.fields,
        raw: raw?.fields,
        targetTableId: work.target_table_id,
      });
      const chosen = routes.find((route) =>
        evaluateConditions(row, route.conditions),
      );
      if (!chosen) return [];
      return [
        planTargetChange({
          row: work,
          targetTableId: chosen.catalog_table_id,
          trees,
          identityByTable,
          fieldMetas,
          fieldKeys: ctx.fieldKeys,
        }).update,
      ];
    });
    const applied = await updateWorkRows({ workTable: ctx.workTable, updates });
    assigned += applied.size;
    skipped += batch.length - applied.size;
  });
  if (assigned > 0) await runFill(input);
  return { assigned, skipped, kind: "table_assignment" };
}
