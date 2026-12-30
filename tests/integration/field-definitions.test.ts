import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getManageDb } from "@/core/db/manage";
import { fieldDefinitions, catalogs, users } from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import { eq } from "drizzle-orm";

/**
 * Smoke integration: field_definitions lifecycle + unique key + transitions via SQL.
 */
describe("field_definitions schema integration", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const fieldId = createSystemId("FLD");
  const key = `it_field_${fieldId.slice(-8).toLowerCase()}`;
  let db: ReturnType<typeof getManageDb>;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-field-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Field",
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-field-catalog-${catalogId}`,
      displayName: `it-field-catalog-${catalogId}`,
      alias: `it-field-catalog-${catalogId}`,
    });
  });

  afterAll(async () => {
    await db.delete(fieldDefinitions).where(eq(fieldDefinitions.id, fieldId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("inserts proposed, approves, retires; rejects duplicate key", async () => {
    await db.insert(fieldDefinitions).values({
      id: fieldId,
      key,
      labelHe: "שדה בדיקה",
      status: "proposed",
      proposedBy: userId,
      proposedForCatalogId: catalogId,
    });

    await db
      .update(fieldDefinitions)
      .set({
        status: "approved",
        decidedBy: userId,
        decidedAt: new Date(),
        rowVersion: 2,
      })
      .where(eq(fieldDefinitions.id, fieldId));

    await db
      .update(fieldDefinitions)
      .set({ status: "retired", rowVersion: 3 })
      .where(eq(fieldDefinitions.id, fieldId));

    const rows = await db
      .select()
      .from(fieldDefinitions)
      .where(eq(fieldDefinitions.id, fieldId));
    expect(rows[0]?.status).toBe("retired");

    await expect(
      db.insert(fieldDefinitions).values({
        id: createSystemId("FLD"),
        key,
        labelHe: "כפילות",
        status: "proposed",
        proposedBy: userId,
        proposedForCatalogId: catalogId,
      }),
    ).rejects.toMatchObject({ cause: { code: "23505" } });
  });
});
