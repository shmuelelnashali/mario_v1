import "server-only";

import { withManageUow } from "@/core/db/uow";
import { errorFields } from "@/core/observability/error-fields";
import { logger } from "@/core/observability/logger";
import { createPublishRun } from "@/modules/runs/public";

import * as repo from "../repository";

const RELAY_LIMIT = 100;

type OutboxRow = Awaited<ReturnType<typeof repo.listWaitingOutboxRows>>[number];

async function relayOne(row: OutboxRow): Promise<void> {
  await withManageUow(async (tx) => {
    // A deleted Dataset took its rows with it; there is nothing to publish.
    if (!(await repo.lockDatasetExists(row.datasetId, tx))) return;
    const isNew = await repo.insertCommit(
      {
        id: row.commitId,
        catalogId: row.catalogId,
        datasetId: row.datasetId,
        workTable: row.workTable,
        approvedBy: row.approvedBy,
        targets: row.targets,
        totalRows: row.totalRows,
        createdAt: row.createdAt,
      },
      tx,
    );
    if (!isNew) return;
    const runId = await createPublishRun(
      {
        idempotencyKey: row.commitId,
        createdBy: row.approvedBy,
        datasetId: row.datasetId,
        commitId: row.commitId,
      },
      tx,
    );
    await repo.setCommitRun(row.commitId, runId, tx);
  });
  await repo.markOutboxRelayed(row.commitId);
}

/**
 * Copy the recorded Commits to manage, where the worker finds them. Safe to
 * repeat and to run in two places at once: the Commit's id decides.
 */
export async function relayCommits(): Promise<void> {
  for (const row of await repo.listWaitingOutboxRows(RELAY_LIMIT)) {
    try {
      await relayOne(row);
    } catch (error) {
      // The others must not wait for this one; the next relay tries again.
      logger.error(
        { err: errorFields(error), commit_id: row.commitId },
        "Failed to relay a commit",
      );
    }
  }
}

/** Right after an approval, which stands whether or not this works. */
export async function relayCommitsNow(): Promise<void> {
  try {
    await relayCommits();
  } catch (error) {
    logger.error(
      { err: errorFields(error) },
      "Failed to relay commits after an approval",
    );
  }
}
