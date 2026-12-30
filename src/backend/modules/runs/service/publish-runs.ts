import "server-only";

import type { ManageTx } from "@/core/db/uow";
import { createSystemId } from "@/core/ids";

import * as repo from "../repository";
import { assertSameRequest } from "./access";

const OPERATION = "publish";

type PublishRunInput = {
  idempotencyKey: string;
  createdBy: string;
  datasetId: string;
  commitId: string;
};

/** Whether this user already started a run for the Commit with this key. */
export async function isPublishRunReplay(
  input: PublishRunInput,
): Promise<boolean> {
  const existing = await repo.findRunByIdempotency(
    input.createdBy,
    input.idempotencyKey,
  );
  if (!existing) return false;
  assertSameRequest(existing, {
    operationType: OPERATION,
    subjectId: input.commitId,
  });
  return true;
}

/** The Run that shows a Commit's progress. Returns its id. */
export async function createPublishRun(
  input: PublishRunInput,
  tx: ManageTx,
): Promise<string> {
  const id = createSystemId("RUN");
  await repo.insertRun(
    {
      id,
      operationType: OPERATION,
      idempotencyKey: input.idempotencyKey,
      createdBy: input.createdBy,
      datasetId: input.datasetId,
      subjectId: input.commitId,
    },
    tx,
  );
  return id;
}

export async function markRunCancelled(runId: string): Promise<void> {
  await repo.updateRun(runId, {
    status: "cancelled",
    finishedAt: new Date(),
  });
}
