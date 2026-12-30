import "server-only";

import { and, desc, eq, like, or } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import {
  datasets,
  type RawColumnSnapshot,
  type WorkColumnSnapshot,
} from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

export type { RawColumnSnapshot, WorkColumnSnapshot };

type Db = ManageTx | ReturnType<typeof getManageDb>;

function db(client?: ManageTx): Db {
  return client ?? getManageDb();
}

export async function insertDataset(
  input: {
    id: string;
    catalogId: string;
    name: string;
    workColumns: WorkColumnSnapshot[];
    createdBy: string;
  },
  client?: ManageTx,
) {
  const [row] = await db(client).insert(datasets).values(input).returning();
  return row;
}

/** Names on the catalog that are `name` itself or a numbered copy of it. */
export async function listDatasetNamesLike(
  catalogId: string,
  name: string,
  client?: ManageTx,
): Promise<string[]> {
  const escaped = name.replace(/[\\%_]/g, (match) => `\\${match}`);
  const rows = await db(client)
    .select({ name: datasets.name })
    .from(datasets)
    .where(
      and(
        eq(datasets.catalogId, catalogId),
        or(eq(datasets.name, name), like(datasets.name, `${escaped} (%)`)),
      ),
    );
  return rows.map((row) => row.name);
}

export async function updateDatasetRawColumns(
  id: string,
  rawColumns: RawColumnSnapshot[],
  client?: ManageTx,
): Promise<void> {
  await db(client)
    .update(datasets)
    .set({ rawColumns, updatedAt: new Date() })
    .where(eq(datasets.id, id));
}

export async function deleteDatasetById(
  id: string,
  client?: ManageTx,
): Promise<void> {
  // physical_registry rows cascade with the Dataset.
  await db(client).delete(datasets).where(eq(datasets.id, id));
}

/** Newest first. */
export async function listDatasetRows(client?: ManageTx) {
  return db(client).select().from(datasets).orderBy(desc(datasets.createdAt));
}

export async function findDatasetById(id: string, client?: ManageTx) {
  const [row] = await db(client)
    .select()
    .from(datasets)
    .where(eq(datasets.id, id))
    .limit(1);
  return row ?? null;
}
