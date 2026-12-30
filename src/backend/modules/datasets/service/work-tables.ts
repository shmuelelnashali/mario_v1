import "server-only";

import { NotFoundError } from "@/core/errors";
import { resolveStagingPair, type StagingPair } from "@/core/physical";
import type { StandardSnapshot } from "@/modules/standards/public";

import type { DatasetDto } from "../schemas";

/** The raw and work tables of an imported Dataset. */
export async function getDatasetWorkTables(
  datasetId: string,
): Promise<StagingPair> {
  const pair = await resolveStagingPair(datasetId);
  if (!pair) {
    throw new NotFoundError("Dataset has no imported tables");
  }
  return pair;
}

/**
 * Work columns a standard asks for: one per distinct `physical_name` (fields
 * of different tables share a column).
 */
export function snapshotColumnNames(snapshot: StandardSnapshot): string[] {
  return [...new Set(snapshot.fields.map((field) => field.physical_name))];
}

/**
 * Standard fields this Dataset's work table has. Its columns are fixed when it
 * is created: a field added later is not there, a removed one stays unused.
 */
export function workFieldKeys(
  dataset: Pick<DatasetDto, "work_columns">,
  snapshot: StandardSnapshot,
): string[] {
  const columns = new Set(dataset.work_columns.map((column) => column.name));
  return snapshotColumnNames(snapshot).filter((name) => columns.has(name));
}
