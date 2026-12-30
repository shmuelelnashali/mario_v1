import "server-only";

import { requireDatasetAccess } from "@/modules/datasets/public";

import * as repo from "../repository";
import type { ColumnMappingListDto } from "../schemas";

/** The Dataset's column mappings: which raw column fills which column, per table. */
export async function listDatasetColumnMappings(
  request: Request,
  datasetId: string,
): Promise<ColumnMappingListDto> {
  await requireDatasetAccess(request, datasetId, "view_datasets");
  const rows = await repo.listColumnMappings(datasetId);
  return {
    items: rows.map((row) => ({
      target_table_id: row.catalogTableId,
      field_key: row.fieldKey,
      raw_column: row.rawColumn,
      write_mode: row.writeMode,
      updated_at: row.updatedAt.toISOString(),
    })),
  };
}
