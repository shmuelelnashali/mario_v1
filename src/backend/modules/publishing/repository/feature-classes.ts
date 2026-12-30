import "server-only";

import { and, eq, inArray, lt, or, sql } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { catalogTableLeases, sdeFeatureClasses } from "@/core/db/schema/manage";
import type { ManageTx } from "@/core/db/uow";

function leaseEnd(seconds: number) {
  return sql`now() + make_interval(secs => ${seconds})`;
}

/**
 * Hold these target tables for a Commit: all of them, or none (false) when
 * someone else holds one. Taking them again renews them.
 */
export async function acquireTableLeases(input: {
  tableIds: readonly string[];
  holder: string;
  leaseSeconds: number;
}): Promise<boolean> {
  // One order for everyone, so that two Commits never wait for each other.
  const tableIds = [...new Set(input.tableIds)].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  if (tableIds.length === 0) return true;
  const expiresAt = leaseEnd(input.leaseSeconds);
  const taken = await getManageDb().transaction(async (tx) => {
    const rows = await tx
      .insert(catalogTableLeases)
      .values(
        tableIds.map((catalogTableId) => ({
          catalogTableId,
          kind: "commit",
          holder: input.holder,
          expiresAt,
        })),
      )
      .onConflictDoUpdate({
        target: catalogTableLeases.catalogTableId,
        set: { kind: "commit", holder: input.holder, expiresAt },
        setWhere: or(
          eq(catalogTableLeases.holder, input.holder),
          lt(catalogTableLeases.expiresAt, sql`now()`),
        ),
      })
      .returning({ id: catalogTableLeases.catalogTableId });
    if (rows.length < tableIds.length) {
      await tx
        .delete(catalogTableLeases)
        .where(eq(catalogTableLeases.holder, input.holder));
    }
    return rows.length;
  });
  return taken === tableIds.length;
}

export async function releaseTableLeases(holder: string): Promise<void> {
  await getManageDb()
    .delete(catalogTableLeases)
    .where(eq(catalogTableLeases.holder, holder));
}

type FeatureClassKey = {
  catalogTableId: string;
  owner: string;
  tableName: string;
};

export async function findAcceptedStructure(
  key: FeatureClassKey,
): Promise<Record<string, unknown> | null> {
  const [row] = await getManageDb()
    .select({ structure: sdeFeatureClasses.structure })
    .from(sdeFeatureClasses)
    .where(
      and(
        eq(sdeFeatureClasses.catalogTableId, key.catalogTableId),
        eq(sdeFeatureClasses.owner, key.owner),
        eq(sdeFeatureClasses.tableName, key.tableName),
      ),
    )
    .limit(1);
  return row?.structure ?? null;
}

export async function insertAcceptedStructure(
  key: FeatureClassKey,
  structure: Record<string, unknown>,
): Promise<void> {
  await getManageDb()
    .insert(sdeFeatureClasses)
    .values({ ...key, structure })
    .onConflictDoNothing();
}

/** Forget what was accepted: the next Commit accepts what it finds. */
export async function deleteAcceptedStructures(
  tableIds: readonly string[],
  tx: ManageTx,
): Promise<void> {
  await tx
    .delete(sdeFeatureClasses)
    .where(inArray(sdeFeatureClasses.catalogTableId, [...tableIds]));
}
