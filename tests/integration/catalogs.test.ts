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
import { NotFoundError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import {
  archiveCatalog,
  archiveCatalogTable,
  createCatalogTable,
  getCatalog,
  listCatalogs,
  listCatalogTables,
  patchCatalog,
  patchCatalogTable,
} from "@/modules/catalog/service";

/**
 * Smoke integration against manage PG: create catalog → table,
 * archive frees active name, hard-delete empty catalog.
 */
describe("catalogs schema integration", () => {
  const catalogId = createSystemId("CAT");
  const reuseCatalogId = createSystemId("CAT");
  const emptyCatalogId = createSystemId("CAT");
  const tableId = createSystemId("CTB");
  const sharedName = `it-reuse-${catalogId}`;
  let db: ReturnType<typeof getManageDb>;

  beforeAll(() => {
    db = getManageDb();
  });

  afterAll(async () => {
    await db.delete(catalogTables).where(eq(catalogTables.id, tableId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db.delete(catalogs).where(eq(catalogs.id, reuseCatalogId));
    await db.delete(catalogs).where(eq(catalogs.id, emptyCatalogId));
  });

  it("inserts catalog and table", async () => {
    await db.insert(catalogs).values({
      id: catalogId,
      key: sharedName,
      displayName: sharedName,
      alias: sharedName,
      description: "integration",
    });

    await db.insert(catalogTables).values({
      id: tableId,
      catalogId,
      key: "roads",
      displayName: "roads",
      alias: "roads",
    });

    const rows = await db
      .select()
      .from(catalogTables)
      .where(eq(catalogTables.id, tableId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.catalogId).toBe(catalogId);
  });

  it("allows reusing an archived catalog name", async () => {
    await db
      .update(catalogs)
      .set({ isActive: false })
      .where(eq(catalogs.id, catalogId));

    await db.insert(catalogs).values({
      id: reuseCatalogId,
      key: sharedName,
      displayName: sharedName,
      alias: sharedName,
      description: "reused name",
    });

    const rows = await db
      .select()
      .from(catalogs)
      .where(eq(catalogs.id, reuseCatalogId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.key).toBe(sharedName);
  });

  it("hard-deletes an empty catalog row", async () => {
    await db.insert(catalogs).values({
      id: emptyCatalogId,
      key: `it-empty-${emptyCatalogId}`,
      displayName: `it-empty-${emptyCatalogId}`,
      alias: `it-empty-${emptyCatalogId}`,
    });
    const deleted = await db
      .delete(catalogs)
      .where(eq(catalogs.id, emptyCatalogId))
      .returning({ id: catalogs.id });
    expect(deleted).toEqual([{ id: emptyCatalogId }]);
  });
});

describe("catalogs archived read API", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const tableId = createSystemId("CTB");
  let db: ReturnType<typeof getManageDb>;
  let authRequest: (url: string, init?: RequestInit) => Request;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-catalog-arch-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Catalogs Archive",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-catalog-arch-${catalogId}`,
      displayName: `it-catalog-arch-${catalogId}`,
      alias: `it-catalog-arch-${catalogId}`,
    });
    await db.insert(catalogTables).values({
      id: tableId,
      catalogId,
      key: "roads",
      displayName: "roads",
      alias: "roads",
    });
    const { authJwtSecret } = loadConfig();
    const accessToken = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      authJwtSecret,
    );
    authRequest = (url, init = {}) =>
      new Request(url, {
        ...init,
        headers: {
          cookie: `${ACCESS_COOKIE}=${accessToken}`,
          ...(init.headers ?? {}),
        },
      });
  });

  afterAll(async () => {
    await db.delete(catalogTables).where(eq(catalogTables.id, tableId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.proposedBy, userId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("stores a table's English alias and SDE owner account as given", async () => {
    const created = await createCatalogTable(
      authRequest(`http://localhost/api/catalogs/${catalogId}/tables`, {
        method: "POST",
      }),
      {
        catalogId,
        body: {
          key: "parcels",
          alias: "Parcels",
          display_name: "חלקות",
          sde_owner: "SDE_OWNER",
          sde_password: "plain-text",
        },
      },
    );
    expect(created).toMatchObject({
      alias: "Parcels",
      sde_owner: "SDE_OWNER",
      sde_password: "plain-text",
    });

    const patched = await patchCatalogTable(
      authRequest(
        `http://localhost/api/catalogs/${catalogId}/tables/${created.id}`,
        {
          method: "PATCH",
          headers: { "If-Match": String(created.row_version) },
        },
      ),
      {
        catalogId,
        tableId: created.id,
        body: { alias: "Land parcels", sde_owner: "OTHER" },
      },
    );
    expect(patched).toMatchObject({
      alias: "Land parcels",
      sde_owner: "OTHER",
      sde_password: "plain-text",
    });
    await db.delete(tableFields).where(eq(tableFields.catalogId, catalogId));
    await db.delete(catalogTables).where(eq(catalogTables.id, created.id));
  });

  it("lists and gets archived catalogs/tables when include_archived is set", async () => {
    await archiveCatalogTable(
      authRequest(
        `http://localhost/api/catalogs/${catalogId}/tables/${tableId}`,
      ),
      { catalogId, tableId },
    );

    const activeTables = await listCatalogTables(
      authRequest(`http://localhost/api/catalogs/${catalogId}/tables`),
      catalogId,
    );
    expect(activeTables.some((t) => t.id === tableId)).toBe(false);

    const tablesWithArchived = await listCatalogTables(
      authRequest(
        `http://localhost/api/catalogs/${catalogId}/tables?include_archived=true`,
      ),
      catalogId,
    );
    expect(tablesWithArchived.find((t) => t.id === tableId)?.is_active).toBe(
      false,
    );

    await archiveCatalog(
      authRequest(`http://localhost/api/catalogs/${catalogId}`),
      catalogId,
    );

    const activeOnly = await listCatalogs(
      authRequest("http://localhost/api/catalogs"),
    );
    expect(activeOnly.some((catalog) => catalog.id === catalogId)).toBe(false);

    const withArchived = await listCatalogs(
      authRequest("http://localhost/api/catalogs?include_archived=true"),
    );
    const archived = withArchived.find((catalog) => catalog.id === catalogId);
    expect(archived?.is_active).toBe(false);

    const got = await getCatalog(
      authRequest(`http://localhost/api/catalogs/${catalogId}`),
      catalogId,
    );
    expect(got.is_active).toBe(false);

    await expect(
      patchCatalog(
        authRequest(`http://localhost/api/catalogs/${catalogId}`, {
          method: "PATCH",
          headers: { "If-Match": String(got.row_version) },
        }),
        catalogId,
        { display_name: "nope" },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
