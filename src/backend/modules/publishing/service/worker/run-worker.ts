import "server-only";

import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

import { loadOracleConfig, loadPublishWorkerConfig } from "@/core/config";
import { OracleError } from "@/core/oracle";
import { errorFields } from "@/core/observability/error-fields";
import { logger } from "@/core/observability/logger";
import { countCommitRows } from "@/core/physical";
import { completeRun, failRun, markRunCancelled } from "@/modules/runs/public";

import { PublishError } from "../../errors";
import * as repo from "../../repository";
import { relayCommits } from "../relay";
import { keepLease, LEASE_SECONDS, type CommitLease } from "./commit-lease";
import { publishCommit, type PublishEnd } from "./publish-commit";

/** Wait before trying again tables that someone else holds. */
const BUSY_SECONDS = 30;
const FIRST_RETRY_SECONDS = 30;

type WorkerConfig = ReturnType<typeof loadPublishWorkerConfig>;

function isPermanent(error: unknown): boolean {
  if (error instanceof PublishError) return true;
  return (
    error instanceof OracleError && error.code !== null && !error.isTransient
  );
}

/** What the user may read. Anything unexpected stays in the log. */
function userMessage(error: unknown): string {
  return error instanceof PublishError || error instanceof OracleError
    ? error.message
    : "Unexpected error while publishing";
}

/** Record the end of a Commit whose rows all have an outcome, or were stopped. */
async function finish(
  commit: repo.CommitRow,
  lease: CommitLease,
  end: { status: "completed" | "failed" | "cancelled"; message: string | null },
): Promise<void> {
  const { published, refused } = await countCommitRows({
    workTable: commit.workTable,
    commitId: commit.id,
  });
  const isRecorded = await repo.updateHeldCommit(lease.hold, {
    status: end.status,
    publishedRows: published,
    failedRows: refused,
    errorMessage: end.message,
    finishedAt: new Date(),
  });
  if (!isRecorded || !commit.runId) return;
  if (end.status === "completed") await completeRun(commit.runId);
  else if (end.status === "cancelled") await markRunCancelled(commit.runId);
  else await failRun(commit.runId, end.message ?? "Publishing failed");
}

async function settleEnd(
  commit: repo.CommitRow,
  lease: CommitLease,
  end: PublishEnd,
): Promise<void> {
  switch (end) {
    case "done": {
      const { refused } = await countCommitRows({
        workTable: commit.workTable,
        commitId: commit.id,
      });
      await finish(
        commit,
        lease,
        refused === 0
          ? { status: "completed", message: null }
          : {
              status: "failed",
              message: `${refused} of ${commit.totalRows} rows were refused; the others were published`,
            },
      );
      return;
    }
    case "cancelled":
      await finish(commit, lease, { status: "cancelled", message: null });
      return;
    case "busy":
    case "stopped":
      await repo.releaseCommit(lease.hold, {
        waitSeconds: end === "busy" ? BUSY_SECONDS : 0,
        isAttempt: false,
        errorMessage: null,
      });
      return;
    case "lost":
      logger.warn({ commit_id: commit.id }, "Commit lease was lost");
  }
}

async function settleError(input: {
  commit: repo.CommitRow;
  lease: CommitLease;
  error: unknown;
  maxAttempts: number;
}): Promise<void> {
  const { commit, lease, error, maxAttempts } = input;
  const message = userMessage(error);
  logger.error(
    { err: errorFields(error), commit_id: commit.id, attempt: commit.attempts },
    "Publishing a commit failed",
  );
  if (isPermanent(error)) {
    await finish(commit, lease, { status: "failed", message });
  } else if (commit.attempts >= maxAttempts) {
    await finish(commit, lease, {
      status: "failed",
      message: `Gave up after ${commit.attempts} attempts: ${message}`,
    });
  } else {
    await repo.releaseCommit(lease.hold, {
      waitSeconds: FIRST_RETRY_SECONDS * 2 ** (commit.attempts - 1),
      isAttempt: true,
      errorMessage: message,
    });
  }
}

/** Claim and publish one Commit. False when none is waiting. */
export async function publishNext(input: {
  holder: string;
  config: Pick<WorkerConfig, "batchSize" | "maxAttempts">;
  signal: AbortSignal;
}): Promise<boolean> {
  const { holder, config, signal } = input;
  const commit = await repo.claimNextCommit({
    holder,
    leaseSeconds: LEASE_SECONDS,
  });
  if (!commit) return false;
  logger.info(
    { commit_id: commit.id, rows: commit.totalRows, attempt: commit.attempts },
    "Publishing a commit",
  );
  const lease = keepLease({ id: commit.id, holder });
  try {
    // A worker that dies on this Commit never gets to give up on it.
    if (commit.attempts > config.maxAttempts) {
      throw new PublishError(`Gave up after ${config.maxAttempts} attempts`);
    }
    const end = await publishCommit({
      commit,
      lease,
      batchSize: config.batchSize,
      signal,
    });
    await settleEnd(commit, lease, end);
    logger.info({ commit_id: commit.id, end }, "Commit work ended");
  } catch (error) {
    await settleError({
      commit,
      lease,
      error,
      maxAttempts: config.maxAttempts,
    });
  } finally {
    await lease.end();
  }
  return true;
}

async function wait(seconds: number, signal: AbortSignal): Promise<void> {
  // Aborting the wait is how the worker is told to stop.
  await sleep(seconds * 1000, undefined, { signal }).catch(() => undefined);
}

/** Publish Commits, one at a time, until the signal aborts. */
export async function runPublishWorker(signal: AbortSignal): Promise<void> {
  if (!loadOracleConfig()) {
    throw new Error("Missing required env: ORACLE_DATABASE_URL");
  }
  const config = loadPublishWorkerConfig();
  const holder = `${hostname()}:${process.pid}:${randomUUID()}`;
  logger.info({ holder, ...config }, "Publish worker started");
  while (!signal.aborted) {
    let hasWork = false;
    try {
      await relayCommits();
      hasWork = await publishNext({ holder, config, signal });
    } catch (error) {
      // A database that is away comes back; the Commit's lease runs out.
      logger.error({ err: errorFields(error) }, "Publish worker loop failed");
    }
    if (!hasWork) await wait(config.pollSeconds, signal);
  }
  logger.info({ holder }, "Publish worker stopped");
}
