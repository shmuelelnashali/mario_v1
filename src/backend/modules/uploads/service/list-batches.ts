import "server-only";

import { parseWithSchema } from "@/core/http/validate";
import {
  getAuthzSnapshot,
  getCurrentUser,
  requireActor,
  type AuthenticatedUser,
  type AuthzSnapshot,
} from "@/modules/identity/public";

import * as repo from "../repository";
import {
  uploadBatchListQuerySchema,
  type UploadBatchListItem,
  type UploadBatchListQuery,
  type UploadBatchListResponse,
} from "../schemas";
import { approvalCountsForDatasets } from "./approval-counts";
import { assertCatalogFilterAllowed } from "./batch-access";
import { uploadBatchName } from "./batch-name";
import { uploadBatchStatus } from "./batch-status";

function parseListQuery(request: Request): UploadBatchListQuery {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return parseWithSchema(uploadBatchListQuerySchema, params);
}

function isViewingOthers(userId: string, query: UploadBatchListQuery): boolean {
  if (query.scope === "all") {
    return true;
  }
  if (query.uploaded_by && query.uploaded_by !== userId) {
    return true;
  }
  return Boolean(query.uploader);
}

function listFilter(input: {
  userId: string;
  isSuperAdmin: boolean;
  catalogIds: readonly string[];
  query: UploadBatchListQuery;
}) {
  const isOthers = isViewingOthers(input.userId, input.query);
  const allowedCatalogIds =
    isOthers && !input.isSuperAdmin ? [...input.catalogIds] : undefined;
  const query = input.query;
  return {
    isOthers,
    allowedCatalogIds,
    filter: {
      uploadedBy: isOthers ? query.uploaded_by : input.userId,
      catalogIds: query.catalog_id ? undefined : allowedCatalogIds,
      catalogId: query.catalog_id,
      uploaderName: query.uploader,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.page_size,
      offset: (query.page - 1) * query.page_size,
    },
  };
}

function uniqueIds(values: Array<string | null>): string[] {
  return [
    ...new Set(values.filter((value): value is string => Boolean(value))),
  ];
}

async function toListItem(
  row: Awaited<ReturnType<typeof repo.listUploadBatches>>[number],
  files: Awaited<ReturnType<typeof repo.listUploadsForBatchIds>>,
): Promise<UploadBatchListItem> {
  const batchFiles = files.filter((file) => file.batchId === row.id);
  const datasetIds = uniqueIds(batchFiles.map((file) => file.datasetId));
  const counts = await approvalCountsForDatasets(datasetIds);
  return {
    batch_id: row.id,
    name: uploadBatchName(row.name, row.fileCount),
    uploaded_by: row.uploadedBy,
    uploader_display_name: row.uploaderDisplayName,
    created_at: row.createdAt.toISOString(),
    catalog_id: row.catalogId,
    catalog_name: row.catalogName,
    file_count: row.fileCount,
    file_names: batchFiles.map((file) => file.originalFileName),
    status: uploadBatchStatus(batchFiles.map((file) => file.status)),
    dataset_ids: datasetIds,
    approved_count: counts.approved_count,
    in_progress_count: counts.in_progress_count,
  };
}

async function listUploadBatchesForActor(
  user: AuthenticatedUser,
  snap: AuthzSnapshot,
  query: UploadBatchListQuery,
): Promise<UploadBatchListResponse> {
  assertCatalogFilterAllowed(user, snap, query.catalog_id);

  const { isOthers, allowedCatalogIds, filter } = listFilter({
    userId: user.id,
    isSuperAdmin: user.isSuperAdmin,
    catalogIds: [...snap.catalogIds],
    query,
  });
  if (isOthers && !user.isSuperAdmin && allowedCatalogIds?.length === 0) {
    return {
      items: [],
      page: query.page,
      page_size: query.page_size,
      total: 0,
    };
  }

  const [rows, total] = await Promise.all([
    repo.listUploadBatches(filter),
    repo.countUploadBatches(filter),
  ]);
  const files = await repo.listUploadsForBatchIds(rows.map((row) => row.id));
  const items = await Promise.all(rows.map((row) => toListItem(row, files)));
  return {
    items,
    page: query.page,
    page_size: query.page_size,
    total,
  };
}

export async function listUploadBatches(
  request: Request,
): Promise<UploadBatchListResponse> {
  const { user, snap } = await requireActor(request);
  return listUploadBatchesForActor(user, snap, parseListQuery(request));
}

/** RSC list: same filters and authz as the HTTP route. */
export async function listUploadBatchesForPage(
  rawQuery: Record<string, string | undefined>,
): Promise<UploadBatchListResponse> {
  const user = await getCurrentUser();
  const snap = await getAuthzSnapshot();
  const query = parseWithSchema(uploadBatchListQuerySchema, rawQuery);
  return listUploadBatchesForActor(user, snap, query);
}
