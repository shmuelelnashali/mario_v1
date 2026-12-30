import "server-only";

import { eq, sql } from "drizzle-orm";

import {
  standardAllowedNodes,
  standardAllowedPaths,
  standardFieldTypes,
  standardLookupLoads,
} from "@/core/db/schema/work";
import type { WorkTx } from "@/core/db/uow";
import { withWorkUow } from "@/core/db/uow";

export type WorkLookupNodeRow = {
  catalogId: string;
  targetTableId: string;
  fieldKey: string;
  code: string;
  parentFieldKey: string;
  parentCode: string;
  isFloating: boolean;
  sortOrder: number;
};

export type WorkLookupPathRow = {
  catalogId: string;
  targetTableId: string;
  fieldKey: string;
  pathCodes: string[];
  pathKey: string;
};

export type WorkLookupTypeRow = {
  catalogId: string;
  targetTableId: string;
  fieldKey: string;
  dataType: string;
  typeParams: Record<string, unknown>;
};

export type WorkLookupRows = {
  nodeRows: WorkLookupNodeRow[];
  pathRows: WorkLookupPathRow[];
  typeRows: WorkLookupTypeRow[];
};

async function replaceLookupRows(
  tx: WorkTx,
  catalogId: string,
  { nodeRows, pathRows, typeRows }: WorkLookupRows,
): Promise<void> {
  await tx
    .delete(standardAllowedNodes)
    .where(eq(standardAllowedNodes.catalogId, catalogId));
  await tx
    .delete(standardAllowedPaths)
    .where(eq(standardAllowedPaths.catalogId, catalogId));
  await tx
    .delete(standardFieldTypes)
    .where(eq(standardFieldTypes.catalogId, catalogId));

  if (nodeRows.length > 0) {
    await tx.insert(standardAllowedNodes).values(nodeRows);
  }
  if (pathRows.length > 0) {
    await tx.insert(standardAllowedPaths).values(pathRows);
  }
  if (typeRows.length > 0) {
    await tx.insert(standardFieldTypes).values(typeRows);
  }

  await tx
    .insert(standardLookupLoads)
    .values({
      catalogId: catalogId,
      status: "loaded",
      loadedAt: new Date(),
      errorMessage: null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: standardLookupLoads.catalogId,
      set: {
        status: "loaded",
        loadedAt: new Date(),
        errorMessage: null,
        updatedAt: new Date(),
      },
    });
}

export async function replaceStandardLookupRows(
  catalogId: string,
  loadRows: () => Promise<WorkLookupRows>,
): Promise<void> {
  await withWorkUow(async (tx) => {
    // Serialize rebuilds per catalog: parallel delete + insert hits the primary
    // keys. Rows are loaded under the lock so an older standard cannot win.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`standard_lookup:${catalogId}`}, 0))`,
    );
    await replaceLookupRows(tx, catalogId, await loadRows());
  });
}
