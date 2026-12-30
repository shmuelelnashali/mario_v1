import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  type SQL,
} from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import {
  catalogs,
  ingestionUploadBatches,
  ingestionUploads,
  users,
} from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

type Db = ManageTx | ReturnType<typeof getManageDb>;

function db(client?: ManageTx): Db {
  return client ?? getManageDb();
}

export type UploadBatchListFilter = {
  uploadedBy?: string;
  catalogIds?: readonly string[];
  catalogId?: string;
  uploaderName?: string;
  from?: Date;
  to?: Date;
  limit: number;
  offset: number;
};

function likeContains(value: string): string {
  return `%${value.replaceAll(/[%_\\]/g, "\\$&")}%`;
}

function listConditions(filter: UploadBatchListFilter): SQL | undefined {
  const conditions: SQL[] = [];
  if (filter.uploadedBy) {
    conditions.push(eq(ingestionUploadBatches.uploadedBy, filter.uploadedBy));
  }
  if (filter.catalogId) {
    conditions.push(eq(ingestionUploadBatches.catalogId, filter.catalogId));
  } else if (filter.catalogIds) {
    conditions.push(isNotNull(ingestionUploadBatches.catalogId));
    conditions.push(
      inArray(ingestionUploadBatches.catalogId, [...filter.catalogIds]),
    );
  }
  if (filter.uploaderName) {
    conditions.push(
      ilike(users.displayName, likeContains(filter.uploaderName)),
    );
  }
  if (filter.from) {
    conditions.push(gte(ingestionUploadBatches.createdAt, filter.from));
  }
  if (filter.to) {
    conditions.push(lte(ingestionUploadBatches.createdAt, filter.to));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

const listSelect = {
  id: ingestionUploadBatches.id,
  name: ingestionUploadBatches.name,
  uploadedBy: ingestionUploadBatches.uploadedBy,
  catalogId: ingestionUploadBatches.catalogId,
  fileCount: ingestionUploadBatches.fileCount,
  createdAt: ingestionUploadBatches.createdAt,
  uploaderDisplayName: users.displayName,
  catalogName: catalogs.displayName,
};

export async function listUploadBatches(
  filter: UploadBatchListFilter,
  client?: ManageTx,
) {
  const where = listConditions(filter);
  const query = db(client)
    .select(listSelect)
    .from(ingestionUploadBatches)
    .innerJoin(users, eq(ingestionUploadBatches.uploadedBy, users.id))
    .leftJoin(catalogs, eq(ingestionUploadBatches.catalogId, catalogs.id));
  const ordered = where
    ? query.where(where).orderBy(desc(ingestionUploadBatches.createdAt))
    : query.orderBy(desc(ingestionUploadBatches.createdAt));
  return ordered.limit(filter.limit).offset(filter.offset);
}

export async function countUploadBatches(
  filter: Omit<UploadBatchListFilter, "limit" | "offset">,
  client?: ManageTx,
): Promise<number> {
  const where = listConditions({ ...filter, limit: 0, offset: 0 });
  const query = db(client)
    .select({ total: count() })
    .from(ingestionUploadBatches)
    .innerJoin(users, eq(ingestionUploadBatches.uploadedBy, users.id));
  const [row] = where ? await query.where(where) : await query;
  return Number(row?.total ?? 0);
}

export async function findUploadBatchListRow(
  batchId: string,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .select(listSelect)
    .from(ingestionUploadBatches)
    .innerJoin(users, eq(ingestionUploadBatches.uploadedBy, users.id))
    .leftJoin(catalogs, eq(ingestionUploadBatches.catalogId, catalogs.id))
    .where(eq(ingestionUploadBatches.id, batchId))
    .limit(1);
  return row ?? null;
}

export async function listUploadsForBatchIds(
  batchIds: readonly string[],
  client?: ManageTx,
) {
  if (batchIds.length === 0) {
    return [];
  }
  return db(client)
    .select({
      id: ingestionUploads.id,
      batchId: ingestionUploads.batchId,
      originalFileName: ingestionUploads.originalFileName,
      status: ingestionUploads.status,
      datasetId: ingestionUploads.datasetId,
      catalogId: ingestionUploads.catalogId,
      createdAt: ingestionUploads.createdAt,
    })
    .from(ingestionUploads)
    .where(inArray(ingestionUploads.batchId, [...batchIds]))
    .orderBy(asc(ingestionUploads.createdAt));
}
