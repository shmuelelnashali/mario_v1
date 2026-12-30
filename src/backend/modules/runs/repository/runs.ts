import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { runs } from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

type Db = ManageTx | ReturnType<typeof getManageDb>;

function db(client?: ManageTx): Db {
  return client ?? getManageDb();
}

export async function insertRun(
  input: {
    id: string;
    operationType: string;
    idempotencyKey: string;
    createdBy: string;
    datasetId?: string | null;
    subjectId?: string | null;
    requestBody?: Record<string, unknown>;
  },
  client?: ManageTx,
) {
  const [row] = await db(client)
    .insert(runs)
    .values({
      id: input.id,
      operationType: input.operationType,
      idempotencyKey: input.idempotencyKey,
      createdBy: input.createdBy,
      datasetId: input.datasetId ?? null,
      subjectId: input.subjectId ?? null,
      requestBody: input.requestBody ?? {},
      status: "queued",
      progress: 0,
    })
    .returning();
  return row;
}

export async function findRunByIdempotency(
  createdBy: string,
  idempotencyKey: string,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .select()
    .from(runs)
    .where(
      and(
        eq(runs.createdBy, createdBy),
        eq(runs.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function deleteRunsByDataset(
  datasetId: string,
  client?: ManageTx,
): Promise<void> {
  await db(client).delete(runs).where(eq(runs.datasetId, datasetId));
}

export async function findRunById(id: string, client?: ManageTx) {
  const [row] = await db(client)
    .select()
    .from(runs)
    .where(eq(runs.id, id))
    .limit(1);
  return row ?? null;
}

export async function findLatestRunBySubject(
  subjectId: string,
  operationType = "ingestion_import",
  client?: ManageTx,
) {
  const [row] = await db(client)
    .select()
    .from(runs)
    .where(
      and(eq(runs.subjectId, subjectId), eq(runs.operationType, operationType)),
    )
    .orderBy(desc(runs.createdAt))
    .limit(1);
  return row ?? null;
}

export async function updateRun(
  id: string,
  patch: Partial<{
    status: string;
    progress: number;
    stage: string | null;
    errorMessage: string | null;
    cancelRequested: boolean;
    startedAt: Date | null;
    finishedAt: Date | null;
    result: Record<string, unknown> | null;
  }>,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(runs)
    .set({
      ...patch,
      updatedAt: new Date(),
    })
    .where(eq(runs.id, id))
    .returning();
  return row ?? null;
}

/** The latest run of this kind on the Dataset that completed. */
export async function findLatestCompletedRunForDataset(
  datasetId: string,
  operationType: string,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .select()
    .from(runs)
    .where(
      and(
        eq(runs.datasetId, datasetId),
        eq(runs.operationType, operationType),
        eq(runs.status, "completed"),
      ),
    )
    .orderBy(desc(runs.createdAt))
    .limit(1);
  return row ?? null;
}

/** A queued or running run of one of these kinds on the Dataset. */
export async function findActiveRunForDataset(
  datasetId: string,
  operationTypes: readonly string[],
  client?: ManageTx,
) {
  const [row] = await db(client)
    .select()
    .from(runs)
    .where(
      and(
        eq(runs.datasetId, datasetId),
        inArray(runs.operationType, [...operationTypes]),
        inArray(runs.status, ["queued", "running"]),
      ),
    )
    .limit(1);
  return row ?? null;
}
