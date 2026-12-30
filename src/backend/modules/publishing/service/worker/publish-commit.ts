import "server-only";

import { withOracleSession } from "@/core/oracle";
import { countCommitRows } from "@/core/physical";
import { isCancelRequested, updateRunProgress } from "@/modules/runs/public";
import { loadStandardSnapshot } from "@/modules/standards/public";

import * as repo from "../../repository";
import type { CommitLease } from "./commit-lease";
import {
  checkClasses,
  loadTargetTable,
  type TargetTable,
  type WritableClasses,
} from "./target-table";
import { writeBatch } from "./write-batch";

/** Why the work on a Commit ended without an error. */
export type PublishEnd =
  /** Every row has an outcome. */
  | "done"
  | "cancelled"
  /** Another Commit or a schema change holds one of its tables. */
  | "busy"
  /** The worker is shutting down. */
  | "stopped"
  /** Another worker holds the Commit. */
  | "lost";

type Job = {
  commit: repo.CommitRow;
  lease: CommitLease;
  batchSize: number;
  signal: AbortSignal;
};

async function reportProgress({ commit, lease }: Job): Promise<void> {
  const { published, refused } = await countCommitRows({
    workTable: commit.workTable,
    commitId: commit.id,
  });
  await repo.updateHeldCommit(lease.hold, {
    publishedRows: published,
    failedRows: refused,
  });
  if (!commit.runId) return;
  const share = (published + refused) / Math.max(commit.totalRows, 1);
  await updateRunProgress({
    runId: commit.runId,
    progress: Math.min(99, Math.max(1, Math.floor(share * 100))),
    stage: "publishing",
  });
}

async function reasonToStop(job: Job): Promise<PublishEnd | null> {
  if (job.lease.isLost()) return "lost";
  if (job.commit.runId && (await isCancelRequested(job.commit.runId))) {
    return "cancelled";
  }
  return job.signal.aborted ? "stopped" : null;
}

async function writeTable(
  job: Job,
  table: TargetTable,
  classes: WritableClasses,
): Promise<PublishEnd | null> {
  return withOracleSession(table, async (session) => {
    for (;;) {
      const stop = await reasonToStop(job);
      if (stop) return stop;
      const input = { table, classes, batchSize: job.batchSize };
      if ((await writeBatch(session, input)) === 0) return null;
      await reportProgress(job);
    }
  });
}

/**
 * Publish a held Commit. Every feature class is checked before the first row
 * is written, so a structure problem leaves the target untouched.
 */
export async function publishCommit(job: Job): Promise<PublishEnd> {
  const { commit, lease } = job;
  const early = await reasonToStop(job);
  if (early) return early;
  const tableIds = commit.targets.map((target) => target.catalog_table_id);
  if (!(await lease.takeTables(tableIds))) return "busy";
  const snapshot = await loadStandardSnapshot(commit.catalogId);
  const checked: { table: TargetTable; classes: WritableClasses }[] = [];
  for (const targetTableId of tableIds) {
    const table = await loadTargetTable({
      catalogId: commit.catalogId,
      snapshot,
      scope: {
        workTable: commit.workTable,
        commitId: commit.id,
        targetTableId,
      },
    });
    const classes = await withOracleSession(table, (session) =>
      checkClasses(session, table),
    );
    checked.push({ table, classes });
  }
  for (const { table, classes } of checked) {
    const stop = await writeTable(job, table, classes);
    if (stop) return stop;
  }
  return "done";
}
