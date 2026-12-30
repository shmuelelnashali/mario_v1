import "server-only";

import { withWorkUow } from "@/core/db/uow";
import { ConflictError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { approveWorkRows, type WorkRow } from "@/core/physical";

import * as repo from "../repository";

export type ApprovalKey = {
  approvedBy: string;
  idempotencyKey: string;
  datasetId: string;
};

/** What an approval with this key answered before; null when there was none. */
export async function findCommitReplay(
  key: ApprovalKey,
): Promise<Record<string, unknown> | null> {
  const row = await repo.findOutboxRow(key);
  if (!row) return null;
  if (row.datasetId !== key.datasetId) {
    throw new ConflictError(
      "Idempotency-Key was already used for a different request",
    );
  }
  return row.response;
}

function countByTable(tableIds: readonly string[]) {
  const counts = new Map<string, number>();
  for (const id of tableIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([catalog_table_id, rows]) => ({
    catalog_table_id,
    rows,
  }));
}

/**
 * Approve rows into a new Commit: the rows are marked and the Commit recorded
 * in one work-DB transaction. No Commit when no row was approved.
 */
export async function approveIntoCommit<T extends Record<string, unknown>>(
  input: ApprovalKey & {
    catalogId: string;
    workTable: string;
    rows: readonly Pick<WorkRow, "row_id" | "row_version">[];
    /** The answer to the caller, kept for a repeat of the request. */
    respond: (approved: number, commitId: string | null) => T;
  },
): Promise<T> {
  const commitId = createSystemId("CMT");
  return withWorkUow(async (tx) => {
    const tableIds = await approveWorkRows({ ...input, commitId }, tx);
    if (tableIds.length === 0) return input.respond(0, null);
    const response = input.respond(tableIds.length, commitId);
    await repo.insertOutboxRow(
      {
        commitId,
        idempotencyKey: input.idempotencyKey,
        approvedBy: input.approvedBy,
        catalogId: input.catalogId,
        datasetId: input.datasetId,
        workTable: input.workTable,
        targets: countByTable(tableIds),
        totalRows: tableIds.length,
        response,
      },
      tx,
    );
    return response;
  });
}
