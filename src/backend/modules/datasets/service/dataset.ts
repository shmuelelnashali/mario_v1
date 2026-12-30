import "server-only";

import { NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import type { ManageTx } from "@/core/db/uow";
import { getCatalogById } from "@/modules/catalog/public";
import { can, getCurrentUser } from "@/modules/identity/public";

import * as repo from "../repository";
import type { RawColumnSnapshot, WorkColumnSnapshot } from "../repository";
import type { DatasetDto, DatasetListItem } from "../schemas";

type Row = NonNullable<Awaited<ReturnType<typeof repo.findDatasetById>>>;

function toDatasetDto(row: Row): DatasetDto {
  return {
    id: row.id,
    catalog_id: row.catalogId,
    name: row.name,
    raw_columns: row.rawColumns,
    work_columns: row.workColumns,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString(),
  };
}

/** `name`, or `name (2)`, `name (3)`… when the catalog already has it. */
async function freeName(
  catalogId: string,
  name: string,
  client?: ManageTx,
): Promise<string> {
  const taken = new Set(
    await repo.listDatasetNamesLike(catalogId, name, client),
  );
  let candidate = name;
  for (let copy = 2; taken.has(candidate); copy += 1) {
    candidate = `${name} (${copy})`;
  }
  return candidate;
}

export async function createDataset(input: {
  catalogId: string;
  name: string;
  workColumns: WorkColumnSnapshot[];
  createdBy: string;
  client?: ManageTx;
}): Promise<DatasetDto> {
  const row = await repo.insertDataset(
    {
      id: createSystemId("DST"),
      catalogId: input.catalogId,
      name: await freeName(input.catalogId, input.name, input.client),
      workColumns: input.workColumns,
      createdBy: input.createdBy,
    },
    input.client,
  );
  if (!row) {
    throw new Error("Failed to insert dataset");
  }
  return toDatasetDto(row);
}

/** Datasets of the catalogs the signed-in user may view, newest first. */
export async function listDatasets(): Promise<DatasetListItem[]> {
  await getCurrentUser();
  const rows = await repo.listDatasetRows();
  const catalogNames = new Map<string, string>();
  for (const catalogId of new Set(rows.map((row) => row.catalogId))) {
    if (
      !(await can({ type: "particular", action: "view_datasets", catalogId }))
    )
      continue;
    const catalog = await getCatalogById(catalogId);
    if (catalog) catalogNames.set(catalogId, catalog.display_name);
  }
  return rows.flatMap((row) => {
    const catalogName = catalogNames.get(row.catalogId);
    return catalogName === undefined
      ? []
      : [{ ...toDatasetDto(row), catalog_name: catalogName }];
  });
}

export async function getDataset(id: string): Promise<DatasetDto | null> {
  const row = await repo.findDatasetById(id);
  if (!row) {
    return null;
  }
  return toDatasetDto(row);
}

export async function requireDataset(id: string): Promise<DatasetDto> {
  const dataset = await getDataset(id);
  if (!dataset) {
    throw new NotFoundError("Dataset not found");
  }
  return dataset;
}

/** Written by the import once the raw table's columns are known. */
export async function setDatasetRawColumns(
  id: string,
  rawColumns: RawColumnSnapshot[],
): Promise<void> {
  await repo.updateDatasetRawColumns(id, rawColumns);
}

/** Deletes the Dataset row; its registry rows cascade. Callers own the rest. */
export async function deleteDatasetRow(
  id: string,
  client?: ManageTx,
): Promise<void> {
  await repo.deleteDatasetById(id, client);
}
