import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { createCatalogTable } from "@/modules/catalog/service";
import type * as StandardsPublic from "@/modules/standards/public";

const identityStep = vi.hoisted(() => ({ shouldFail: false }));

vi.mock("@/modules/standards/public", async (importOriginal) => {
  const actual = await importOriginal<typeof StandardsPublic>();
  return {
    ...actual,
    ensureIdentityFieldForTable: (
      ...args: Parameters<typeof actual.ensureIdentityFieldForTable>
    ) => {
      if (identityStep.shouldFail) {
        throw new Error("identity field step failed");
      }
      return actual.ensureIdentityFieldForTable(...args);
    },
  };
});

/** Creating a table and its identity field is one unit: a failure in the second step leaves no table behind. */
describe("catalog table creation atomicity", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  let db: ReturnType<typeof getManageDb>;
  let authRequest: Request;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-catalog-atomic-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Catalogs Atomic",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-catalog-atomic-${catalogId}`,
      displayName: `it-catalog-atomic-${catalogId}`,
      alias: `it-catalog-atomic-${catalogId}`,
    });
    const { authJwtSecret } = loadConfig();
    const accessToken = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      authJwtSecret,
    );
    authRequest = new Request(
      `http://localhost/api/catalogs/${catalogId}/tables`,
      {
        method: "POST",
        headers: { cookie: `${ACCESS_COOKIE}=${accessToken}` },
      },
    );
  });

  afterAll(async () => {
    identityStep.shouldFail = false;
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

  it("rolls back the table when the identity field step fails", async () => {
    identityStep.shouldFail = true;

    await expect(
      createCatalogTable(authRequest, {
        catalogId,
        body: { key: "parcels", alias: "Parcels", display_name: "חלקות" },
      }),
    ).rejects.toThrow("identity field step failed");

    const tables = await db
      .select()
      .from(catalogTables)
      .where(eq(catalogTables.catalogId, catalogId));
    expect(tables).toHaveLength(0);
    const fields = await db
      .select()
      .from(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    expect(fields).toHaveLength(0);
  });

  it("creates the table together with its identity field when nothing fails", async () => {
    identityStep.shouldFail = false;

    const created = await createCatalogTable(authRequest, {
      catalogId,
      body: { key: "parcels", alias: "Parcels", display_name: "חלקות" },
    });

    const fields = await db
      .select()
      .from(tableFields)
      .where(eq(tableFields.catalogTableId, created.id));
    expect(fields.filter((field) => field.isId)).toHaveLength(1);
  });
});
