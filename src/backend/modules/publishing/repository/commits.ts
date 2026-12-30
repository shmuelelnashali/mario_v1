import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { commits, datasets } from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

export type CommitRow = typeof commits.$inferSelect;

export type CommitPatch = Partial<
  Pick<
    CommitRow,
    "status" | "publishedRows" | "failedRows" | "errorMessage" | "finishedAt"
  >
>;

/** The Dataset still exists, and will until this transaction ends. */
export async function lockDatasetExists(
  datasetId: string,
  tx: ManageTx,
): Promise<boolean> {
  const rows = await tx
    .select({ id: datasets.id })
    .from(datasets)
    .where(eq(datasets.id, datasetId))
    .for("key share");
  return rows.length > 0;
}

/** False when the Commit is there already. */
export async function insertCommit(
  row: typeof commits.$inferInsert,
  tx: ManageTx,
): Promise<boolean> {
  const rows = await tx
    .insert(commits)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: commits.id });
  return rows.length > 0;
}

export async function setCommitRun(
  id: string,
  runId: string,
  tx: ManageTx,
): Promise<void> {
  await tx.update(commits).set({ runId }).where(eq(commits.id, id));
}

export async function findCommit(id: string): Promise<CommitRow | null> {
  const [row] = await getManageDb()
    .select()
    .from(commits)
    .where(eq(commits.id, id))
    .limit(1);
  return row ?? null;
}

export async function listDatasetCommits(
  datasetId: string,
  limit: number,
): Promise<CommitRow[]> {
  return getManageDb()
    .select()
    .from(commits)
    .where(eq(commits.datasetId, datasetId))
    .orderBy(desc(commits.createdAt))
    .limit(limit);
}

/** Put a Commit that ended without success back in line. Null: it did not. */
export async function requeueCommit(
  id: string,
  tx: ManageTx,
): Promise<CommitRow | null> {
  const [row] = await tx
    .update(commits)
    .set({
      status: "ready",
      attempts: 0,
      failedRows: 0,
      errorMessage: null,
      finishedAt: null,
      availableAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(
      and(eq(commits.id, id), inArray(commits.status, ["failed", "cancelled"])),
    )
    .returning();
  return row ?? null;
}

/** Statuses of the Dataset's open Commits, locked until the transaction ends. */
export async function lockOpenCommits(
  datasetId: string,
  tx: ManageTx,
): Promise<string[]> {
  const rows = await tx
    .select({ status: commits.status })
    .from(commits)
    .where(
      and(
        eq(commits.datasetId, datasetId),
        inArray(commits.status, ["ready", "running"]),
      ),
    )
    .for("update");
  return rows.map((row) => row.status);
}

export async function cancelReadyCommits(
  datasetId: string,
  tx: ManageTx,
): Promise<void> {
  await tx
    .update(commits)
    .set({
      status: "cancelled",
      finishedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(and(eq(commits.datasetId, datasetId), eq(commits.status, "ready")));
}

function leaseEnd(seconds: number) {
  return sql`now() + make_interval(secs => ${seconds})`;
}

/**
 * Take the Commit that has waited longest: one that is due, or one whose
 * worker stopped renewing its lease. Two workers never take the same one.
 */
export async function claimNextCommit(input: {
  holder: string;
  leaseSeconds: number;
}): Promise<CommitRow | null> {
  const [row] = await getManageDb()
    .update(commits)
    .set({
      status: "running",
      attempts: sql`${commits.attempts} + 1`,
      leaseHolder: input.holder,
      leaseExpiresAt: leaseEnd(input.leaseSeconds),
      startedAt: sql`coalesce(${commits.startedAt}, now())`,
      updatedAt: sql`now()`,
    })
    .where(
      eq(
        commits.id,
        sql`(SELECT id FROM commits
             WHERE (status = 'ready' AND available_at <= now())
                OR (status = 'running' AND lease_expires_at < now())
             ORDER BY available_at, created_at
             LIMIT 1 FOR UPDATE SKIP LOCKED)`,
      ),
    )
    .returning();
  return row ?? null;
}

type Hold = { id: string; holder: string };

function heldBy({ id, holder }: Hold) {
  return and(
    eq(commits.id, id),
    eq(commits.leaseHolder, holder),
    eq(commits.status, "running"),
  );
}

/** False when another worker holds the Commit by now. */
export async function renewCommitLease(
  hold: Hold,
  leaseSeconds: number,
): Promise<boolean> {
  const rows = await getManageDb()
    .update(commits)
    .set({ leaseExpiresAt: leaseEnd(leaseSeconds) })
    .where(heldBy(hold))
    .returning({ id: commits.id });
  return rows.length > 0;
}

/** Write to a Commit this worker holds. False: it does not hold it any more. */
export async function updateHeldCommit(
  hold: Hold,
  patch: CommitPatch,
): Promise<boolean> {
  const hasEnded = patch.status !== undefined && patch.status !== "running";
  const rows = await getManageDb()
    .update(commits)
    .set({
      ...patch,
      ...(hasEnded ? { leaseHolder: null, leaseExpiresAt: null } : {}),
      updatedAt: sql`now()`,
    })
    .where(heldBy(hold))
    .returning({ id: commits.id });
  return rows.length > 0;
}

/**
 * Hand a held Commit back, to be claimed again after a wait. `isAttempt` is
 * false when nothing was tried, so the claim does not count.
 */
export async function releaseCommit(
  hold: Hold,
  input: {
    waitSeconds: number;
    isAttempt: boolean;
    errorMessage: string | null;
  },
): Promise<boolean> {
  const rows = await getManageDb()
    .update(commits)
    .set({
      status: "ready",
      leaseHolder: null,
      leaseExpiresAt: null,
      availableAt: leaseEnd(input.waitSeconds),
      errorMessage: input.errorMessage,
      attempts: input.isAttempt
        ? commits.attempts
        : sql`greatest(${commits.attempts} - 1, 0)`,
      updatedAt: sql`now()`,
    })
    .where(heldBy(hold))
    .returning({ id: commits.id });
  return rows.length > 0;
}
