import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import {
  ingestionLayers,
  ingestionUploads,
  physicalRegistry,
  users,
  type IngestionColumnConfig,
} from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

const UPLOAD_LIST_LIMIT = 100;

type Db = ManageTx | ReturnType<typeof getManageDb>;

function db(client?: ManageTx): Db {
  return client ?? getManageDb();
}

export async function insertUpload(
  input: {
    id: string;
    originalFileName: string;
    sizeBytes: number;
    checksumSha256: string | null;
    tempPath: string;
    uploadedBy: string;
    detectedFormat?: string | null;
    status?: string;
    batchId?: string | null;
    catalogId?: string | null;
  },
  client?: ManageTx,
) {
  const [row] = await db(client)
    .insert(ingestionUploads)
    .values({
      id: input.id,
      originalFileName: input.originalFileName,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      tempPath: input.tempPath,
      uploadedBy: input.uploadedBy,
      detectedFormat: input.detectedFormat ?? null,
      status: input.status ?? "uploaded",
      batchId: input.batchId ?? null,
      catalogId: input.catalogId ?? null,
    })
    .returning();
  return row;
}

export async function findUploadById(id: string, client?: ManageTx) {
  const [row] = await db(client)
    .select()
    .from(ingestionUploads)
    .where(eq(ingestionUploads.id, id))
    .limit(1);
  return row ?? null;
}

export async function listUploadsForUser(
  input: { uploadedBy?: string; limit?: number },
  client?: ManageTx,
) {
  const limit = input.limit ?? UPLOAD_LIST_LIMIT;
  const base = db(client)
    .select({
      id: ingestionUploads.id,
      originalFileName: ingestionUploads.originalFileName,
      sizeBytes: ingestionUploads.sizeBytes,
      detectedFormat: ingestionUploads.detectedFormat,
      status: ingestionUploads.status,
      datasetId: ingestionUploads.datasetId,
      uploadedBy: ingestionUploads.uploadedBy,
      createdAt: ingestionUploads.createdAt,
      uploaderDisplayName: users.displayName,
    })
    .from(ingestionUploads)
    .innerJoin(users, eq(ingestionUploads.uploadedBy, users.id));

  if (input.uploadedBy) {
    return base
      .where(eq(ingestionUploads.uploadedBy, input.uploadedBy))
      .orderBy(desc(ingestionUploads.createdAt))
      .limit(limit);
  }

  return base.orderBy(desc(ingestionUploads.createdAt)).limit(limit);
}

export async function updateUpload(
  id: string,
  patch: Partial<{
    detectedFormat: string | null;
    status: string;
    datasetId: string | null;
    catalogId: string | null;
    sizeBytes: number;
    checksumSha256: string | null;
  }>,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(ingestionUploads)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(ingestionUploads.id, id))
    .returning();
  return row ?? null;
}

export async function claimUploadForImport(
  uploadId: string,
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(ingestionUploads)
    .set({ status: "importing", updatedAt: new Date() })
    .where(
      and(
        eq(ingestionUploads.id, uploadId),
        inArray(ingestionUploads.status, ["configured", "failed"]),
      ),
    )
    .returning();
  return row ?? null;
}

export async function replaceLayers(
  uploadId: string,
  layers: Array<{
    id: string;
    sourceLayerKey: string;
    displayName: string;
    selected: boolean;
  }>,
  client?: ManageTx,
) {
  await db(client)
    .delete(ingestionLayers)
    .where(eq(ingestionLayers.uploadId, uploadId));
  if (layers.length === 0) {
    return [];
  }
  return db(client)
    .insert(ingestionLayers)
    .values(
      layers.map((layer) => ({
        id: layer.id,
        uploadId,
        sourceLayerKey: layer.sourceLayerKey,
        displayName: layer.displayName,
        selected: layer.selected,
      })),
    )
    .returning();
}

export async function listLayers(uploadId: string, client?: ManageTx) {
  return db(client)
    .select()
    .from(ingestionLayers)
    .where(eq(ingestionLayers.uploadId, uploadId));
}

export async function updateLayerSelection(
  uploadId: string,
  selectedKeys: string[],
  client?: ManageTx,
) {
  const layers = await listLayers(uploadId, client);
  for (const layer of layers) {
    await db(client)
      .update(ingestionLayers)
      .set({
        selected: selectedKeys.includes(layer.sourceLayerKey),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(ingestionLayers.uploadId, uploadId),
          eq(ingestionLayers.id, layer.id),
        ),
      );
  }
}

export async function updateLayerColumns(input: {
  uploadId: string;
  layerKey: string;
  columnConfig: IngestionColumnConfig[];
  client?: ManageTx;
}) {
  const [row] = await db(input.client)
    .update(ingestionLayers)
    .set({ columnConfig: input.columnConfig, updatedAt: new Date() })
    .where(
      and(
        eq(ingestionLayers.uploadId, input.uploadId),
        eq(ingestionLayers.sourceLayerKey, input.layerKey),
      ),
    )
    .returning();
  return row ?? null;
}

export async function updateLayerImportResult(
  layerId: string,
  patch: {
    rawPhysicalId?: string;
    enrichmentPhysicalId?: string;
    importedRows?: number;
    skippedRows?: number;
    failedRows?: number;
  },
  client?: ManageTx,
) {
  const [row] = await db(client)
    .update(ingestionLayers)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(ingestionLayers.id, layerId))
    .returning();
  return row ?? null;
}

export async function insertPhysicalRegistry(
  input: {
    id: string;
    datasetId: string;
    kind: "raw" | "enrichment";
    physicalName: string;
  },
  client?: ManageTx,
) {
  const [row] = await db(client)
    .insert(physicalRegistry)
    .values(input)
    .returning();
  return row;
}

export async function listUploadsByBatchId(batchId: string, client?: ManageTx) {
  return db(client)
    .select()
    .from(ingestionUploads)
    .where(eq(ingestionUploads.batchId, batchId));
}

export async function listUploadIdsByDataset(
  datasetId: string,
  client?: ManageTx,
): Promise<string[]> {
  const rows = await db(client)
    .select({ id: ingestionUploads.id })
    .from(ingestionUploads)
    .where(eq(ingestionUploads.datasetId, datasetId));
  return rows.map((row) => row.id);
}

export async function deleteUploadsByDataset(
  datasetId: string,
  client?: ManageTx,
): Promise<void> {
  await db(client)
    .delete(ingestionUploads)
    .where(eq(ingestionUploads.datasetId, datasetId));
}

export async function deleteUploadById(
  id: string,
  client?: ManageTx,
): Promise<boolean> {
  const deleted = await db(client)
    .delete(ingestionUploads)
    .where(eq(ingestionUploads.id, id))
    .returning({ id: ingestionUploads.id });
  return deleted.length > 0;
}
