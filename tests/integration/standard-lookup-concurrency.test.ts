import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  fieldDefinitions,
  catalogTables,
  catalogs,
  tableFields,
  users,
} from "@/core/db/schema/manage";
import { standardFieldTypes, standardLookupLoads } from "@/core/db/schema/work";
import { getWorkDb } from "@/core/db/work";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { createCatalogTable } from "@/modules/catalog/service";
import { ensureStandardLookupLoaded } from "@/modules/standards/public";

/** Dataset creation and suggestion runs may rebuild one catalog's lookup at the same time. */
describe("standard lookup concurrent rebuild", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");

  beforeAll(async () => {
    const db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-lookup-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Lookup",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-lookup-${catalogId}`,
      displayName: `it-lookup-${catalogId}`,
      alias: `it-lookup-${catalogId}`,
    });
    const accessToken = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      loadConfig().authJwtSecret,
    );
    // A table brings its identity field, so every rebuild has rows to insert.
    await createCatalogTable(
      new Request(`http://localhost/api/catalogs/${catalogId}/tables`, {
        method: "POST",
        headers: { cookie: `${ACCESS_COOKIE}=${accessToken}` },
      }),
      {
        catalogId,
        body: { key: "parcels", alias: "Parcels", display_name: "Parcels" },
      },
    );
  });

  afterAll(async () => {
    const work = getWorkDb();
    await work
      .delete(standardFieldTypes)
      .where(eq(standardFieldTypes.catalogId, catalogId));
    await work
      .delete(standardLookupLoads)
      .where(eq(standardLookupLoads.catalogId, catalogId));

    const db = getManageDb();
    await db.delete(tableFields).where(eq(tableFields.catalogId, catalogId));
    await db
      .delete(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.proposedBy, userId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("lets every parallel rebuild succeed and keeps one copy of the rows", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => ensureStandardLookupLoaded(catalogId)),
    );

    expect(results.filter((r) => r.status === "rejected")).toEqual([]);
    const rows = await getWorkDb()
      .select()
      .from(standardFieldTypes)
      .where(eq(standardFieldTypes.catalogId, catalogId));
    expect(rows).toHaveLength(1);
  });
});
