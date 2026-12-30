import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { commitOutbox } from "@/core/db/schema/work";
import type { WorkTx } from "@/core/db/uow";
import { getWorkDb } from "@/core/db/work";

export type OutboxRow = typeof commitOutbox.$inferSelect;

export async function insertOutboxRow(
  row: typeof commitOutbox.$inferInsert,
  tx: WorkTx,
): Promise<void> {
  await tx.insert(commitOutbox).values(row);
}

export async function findOutboxRow(input: {
  approvedBy: string;
  idempotencyKey: string;
}): Promise<OutboxRow | null> {
  const [row] = await getWorkDb()
    .select()
    .from(commitOutbox)
    .where(
      and(
        eq(commitOutbox.approvedBy, input.approvedBy),
        eq(commitOutbox.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Commits manage does not know yet, oldest first. */
export async function listWaitingOutboxRows(
  limit: number,
): Promise<OutboxRow[]> {
  return getWorkDb()
    .select()
    .from(commitOutbox)
    .where(isNull(commitOutbox.relayedAt))
    .orderBy(asc(commitOutbox.createdAt))
    .limit(limit);
}

export async function markOutboxRelayed(commitId: string): Promise<void> {
  await getWorkDb()
    .update(commitOutbox)
    .set({ relayedAt: new Date() })
    .where(eq(commitOutbox.commitId, commitId));
}
