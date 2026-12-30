import "server-only";

import { withManageUow, type ManageTx } from "@/core/db/uow";
import { ConflictError, NotFoundError } from "@/core/errors";
import { clearRefusedRows, listRefusedRows } from "@/core/physical";
import { requireDatasetAccess } from "@/modules/datasets/public";
import {
  assertCanForRequest,
  type ParticularAction,
} from "@/modules/identity/public";
import { createPublishRun, isPublishRunReplay } from "@/modules/runs/public";

import * as repo from "../repository";
import type {
  CommitDetailDto,
  CommitDto,
  CommitListResponse,
  RetryCommitBody,
} from "../schemas";

const LIST_LIMIT = 50;
const REFUSED_LIMIT = 100;

type LiveCommit = repo.CommitRow & { datasetId: string };

function toDto(row: LiveCommit): CommitDto {
  return {
    id: row.id,
    dataset_id: row.datasetId,
    run_id: row.runId,
    status: row.status as CommitDto["status"],
    total_rows: row.totalRows,
    published_rows: row.publishedRows,
    failed_rows: row.failedRows,
    attempts: row.attempts,
    error_message: row.errorMessage,
    approved_by: row.approvedBy,
    created_at: row.createdAt.toISOString(),
    started_at: row.startedAt?.toISOString() ?? null,
    finished_at: row.finishedAt?.toISOString() ?? null,
  };
}

/** A Commit whose Dataset still exists: without it the rows are gone too. */
async function requireLiveCommit(commitId: string): Promise<LiveCommit> {
  const row = await repo.findCommit(commitId);
  if (!row?.datasetId) throw new NotFoundError("Commit not found");
  return { ...row, datasetId: row.datasetId };
}

async function requireCommitAccess(
  request: Request,
  commitId: string,
  action: ParticularAction,
) {
  const commit = await requireLiveCommit(commitId);
  const user = await assertCanForRequest(request, {
    type: "particular",
    action,
    catalogId: commit.catalogId,
  });
  return { commit, user };
}

export async function listCommits(
  request: Request,
  datasetId: string,
): Promise<CommitListResponse> {
  await requireDatasetAccess(request, datasetId, "view_datasets");
  const rows = await repo.listDatasetCommits(datasetId, LIST_LIMIT);
  return { items: rows.map((row) => toDto({ ...row, datasetId })) };
}

async function toDetail(commit: LiveCommit): Promise<CommitDetailDto> {
  const refused = await listRefusedRows(
    { workTable: commit.workTable, commitId: commit.id },
    REFUSED_LIMIT,
  );
  return { ...toDto(commit), refused_rows: refused };
}

export async function getCommit(
  request: Request,
  commitId: string,
): Promise<CommitDetailDto> {
  const { commit } = await requireCommitAccess(
    request,
    commitId,
    "view_datasets",
  );
  return toDetail(commit);
}

/**
 * Publish again a Commit that failed or was cancelled. Rows already in the
 * target stay as they are; refused rows get another try.
 */
export async function retryCommit(
  input: { request: Request; commitId: string; idempotencyKey: string },
  body: RetryCommitBody,
): Promise<CommitDetailDto> {
  const { request, commitId, idempotencyKey } = input;
  const { commit, user } = await requireCommitAccess(
    request,
    commitId,
    "publish",
  );
  const isAccepting = body.accept_structure_change === true;
  if (isAccepting) {
    await requireCommitAccess(request, commitId, "edit_catalog_schema");
  }
  const run = {
    idempotencyKey,
    createdBy: user.id,
    datasetId: commit.datasetId,
    commitId,
  };
  if (await isPublishRunReplay(run)) return toDetail(commit);
  if (commit.status !== "failed" && commit.status !== "cancelled") {
    throw new ConflictError(`A commit that is ${commit.status} has no retry`);
  }
  await clearRefusedRows({ workTable: commit.workTable, commitId });
  await withManageUow(async (tx) => {
    if (!(await repo.requeueCommit(commitId, tx))) {
      throw new ConflictError("The commit is being published already");
    }
    if (isAccepting) {
      const tableIds = commit.targets.map((target) => target.catalog_table_id);
      await repo.deleteAcceptedStructures(tableIds, tx);
    }
    await repo.setCommitRun(commitId, await createPublishRun(run, tx), tx);
  });
  return toDetail(await requireLiveCommit(commitId));
}

/**
 * Before a Dataset is deleted, in the same transaction: Commits that did not
 * start are cancelled; one that is writing right now stops the deletion.
 */
export async function closeDatasetCommits(
  datasetId: string,
  tx: ManageTx,
): Promise<void> {
  const statuses = await repo.lockOpenCommits(datasetId, tx);
  if (statuses.includes("running")) {
    throw new ConflictError(
      "Rows of this dataset are being published; cancel or wait, then delete",
    );
  }
  await repo.cancelReadyCommits(datasetId, tx);
}
