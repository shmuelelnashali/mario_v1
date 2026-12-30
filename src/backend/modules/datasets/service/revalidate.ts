/**
 * Rows a removed row shared a "unique" value with: they are checked again
 * (entity-status refreshEntityStatus checks every row a write touches).
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import type { WorkRow } from "@/core/physical";
import { listUniquePeers } from "@/modules/rules/public";

import type { DatasetRowsContext } from "./rows-context";

/** Rows sharing a value with this one under a unique check of its table. */
export function rowsSharingValues(
  ctx: Pick<DatasetRowsContext, "snapshot" | "workTable">,
  row: WorkRow,
): Promise<string[]> {
  return listUniquePeers({
    snapshot: ctx.snapshot,
    workTable: ctx.workTable,
    row,
  });
}
