import "server-only";

import { eq, sql } from "drizzle-orm";

import { getWorkDb } from "@/core/db/work";
import { datasetColumnMappings } from "@/core/db/schema/work";

export type WriteMode = "only_empty" | "overwrite";

/** One raw column mapped onto one enrichment column, for one target table. */
export type ColumnMappingRow = {
  catalogTableId: string;
  fieldKey: string;
  rawColumn: string;
  writeMode: WriteMode;
  updatedAt: Date;
};

const toWriteMode = (value: string): WriteMode =>
  value === "overwrite" ? "overwrite" : "only_empty";

/** Every mapping of the Dataset, by table then column. */
export async function listColumnMappings(
  datasetId: string,
): Promise<ColumnMappingRow[]> {
  const rows = await getWorkDb()
    .select({
      catalogTableId: datasetColumnMappings.catalogTableId,
      fieldKey: datasetColumnMappings.fieldKey,
      rawColumn: datasetColumnMappings.rawColumn,
      writeMode: datasetColumnMappings.writeMode,
      updatedAt: datasetColumnMappings.updatedAt,
    })
    .from(datasetColumnMappings)
    .where(eq(datasetColumnMappings.datasetId, datasetId))
    .orderBy(
      datasetColumnMappings.catalogTableId,
      datasetColumnMappings.fieldKey,
    );
  return rows.map((row) => ({ ...row, writeMode: toWriteMode(row.writeMode) }));
}

/**
 * Record that the column is filled from `rawColumn` in each of the tables;
 * a table that had another source for the column now has this one.
 */
export async function upsertColumnMappings(input: {
  datasetId: string;
  catalogTableIds: readonly string[];
  fieldKey: string;
  rawColumn: string;
  writeMode: WriteMode;
}): Promise<void> {
  if (input.catalogTableIds.length === 0) return;
  await getWorkDb()
    .insert(datasetColumnMappings)
    .values(
      input.catalogTableIds.map((catalogTableId) => ({
        datasetId: input.datasetId,
        catalogTableId,
        fieldKey: input.fieldKey,
        rawColumn: input.rawColumn,
        writeMode: input.writeMode,
      })),
    )
    .onConflictDoUpdate({
      target: [
        datasetColumnMappings.datasetId,
        datasetColumnMappings.catalogTableId,
        datasetColumnMappings.fieldKey,
      ],
      set: {
        rawColumn: sql`excluded.raw_column`,
        writeMode: sql`excluded.write_mode`,
        updatedAt: sql`now()`,
      },
    });
}

/** Drop the Dataset's mappings with the rest of its work-DB state. */
export async function deleteDatasetColumnMappings(
  datasetId: string,
): Promise<void> {
  await getWorkDb()
    .delete(datasetColumnMappings)
    .where(eq(datasetColumnMappings.datasetId, datasetId));
}
