import "server-only";

import { requireUserFromRequest } from "@/modules/identity/public";

import * as repo from "../repository";
import type { UploadListItem, UploadListResponse } from "../schemas";

function toListItem(
  row: Awaited<ReturnType<typeof repo.listUploadsForUser>>[number],
): UploadListItem {
  return {
    upload_id: row.id,
    original_file_name: row.originalFileName,
    size_bytes: row.sizeBytes,
    detected_format: row.detectedFormat as UploadListItem["detected_format"],
    status: row.status,
    dataset_id: row.datasetId,
    uploaded_by: row.uploadedBy,
    uploader_display_name: row.uploaderDisplayName,
    created_at: row.createdAt.toISOString(),
  };
}

export async function listUploads(
  request: Request,
): Promise<UploadListResponse> {
  const user = await requireUserFromRequest(request);
  const rows = await repo.listUploadsForUser({
    uploadedBy: user.isSuperAdmin ? undefined : user.id,
  });
  return { items: rows.map(toListItem) };
}
