/**
 * Column mappings API: which raw column fills which column, per target table.
 * Docs (Hebrew): docs/enrichment-editing.md
 */
import { configureApiClient } from "@/shared/api/client";
import { suggestionsColumnMappings } from "@/shared/api/generated";
import type { ColumnMapping } from "@/shared/api/generated";

/** The Dataset's recorded mappings (one per table and column). */
export async function fetchColumnMappings(
  datasetId: string,
): Promise<ColumnMapping[]> {
  configureApiClient();
  const { data, error } = await suggestionsColumnMappings({
    path: { datasetId },
  });
  if (error || !data) {
    throw new Error("Failed to load the column mappings");
  }
  return data.items;
}
