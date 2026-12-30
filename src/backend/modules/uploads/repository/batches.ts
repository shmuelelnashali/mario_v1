import "server-only";

import { eq, sql } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { ingestionUploadBatches } from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

type Db = ManageTx | ReturnType<typeof getManageDb>;

function db(client?: ManageTx): Db {
  return client ?? getManageDb();
}

export async function insertUploadBatch(
  input: {
    id: string;
    name: string;
    uploadedBy: string;
    catalogId?: string | null;
    fileCount?: number;
  },
  client?: ManageTx,
) {
  const [row] = await db(client)
    .insert(ingestionUploadBatches)
    .values({
      id: input.id,
      name: input.name,
      uploadedBy: input.uploadedBy,
      catalogId: input.catalogId ?? null,
      fileCount: input.fileCount ?? 0,
    })
    .returning();
  return row;
}

export async function findUploadBatchById(id: string, client?: ManageTx) {
  const [row] = await db(client)
    .select()
    .from(ingestionUploadBatches)
    .where(eq(ingestionUploadBatches.id, id))
    .limit(1);
  return row ?? null;
}

export async function updateUploadBatch(
  id: string,
  patch: Partial<{
    name: string;
    catalogId: string | null;
    fileCount: number;
  }>,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(ingestionUploadBatches)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(ingestionUploadBatches.id, id))
    .returning();
  return row ?? null;
}

export async function incrementUploadBatchFileCount(
  id: string,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(ingestionUploadBatches)
    .set({
      fileCount: sql`${ingestionUploadBatches.fileCount} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(ingestionUploadBatches.id, id))
    .returning();
  return row ?? null;
}

export async function deleteUploadBatchById(
  id: string,
  client?: ManageTx,
): Promise<boolean> {
  const deleted = await db(client)
    .delete(ingestionUploadBatches)
    .where(eq(ingestionUploadBatches.id, id))
    .returning({ id: ingestionUploadBatches.id });
  return deleted.length > 0;
}
