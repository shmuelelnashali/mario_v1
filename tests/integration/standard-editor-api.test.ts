import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { ConflictError, NotFoundError, ValidationError } from "@/core/errors";
import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  datasets,
  fieldDefinitions,
  catalogTables,
  catalogs,
  tableFieldValues,
  tableFields,
  users,
  fieldRules,
  rules,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import {
  listTableFields,
  createTableField,
  createTableFieldValue,
  deleteTableField,
  patchTableField,
} from "@/modules/standards/service";

/**
 * Editor-facing guarantees the UI relies on: conflicts that name the offending
 * input, a type change that reports every bad code, and a field structure that
 * freezes once the catalog has a dataset.
 */
describe("standard editor API (service level)", () => {
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const tableId = createSystemId("CTB");
  const definitionId = createSystemId("FLD");
  const suffix = catalogId.slice(-8).toLowerCase();
  let db: ReturnType<typeof getManageDb>;
  let authRequest: (url: string, init?: RequestInit) => Request;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-editor-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Editor",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values({
      id: catalogId,
      key: `it-editor-${catalogId}`,
      displayName: `it-editor-${catalogId}`,
      alias: `it-editor-${catalogId}`,
    });
    await db.insert(catalogTables).values({
      id: tableId,
      catalogId,
      key: "roads",
      displayName: "roads",
      alias: "roads",
    });
    await db.insert(fieldDefinitions).values({
      id: definitionId,
      key: `cat_${suffix}`,
      labelHe: "קטגוריה",
      status: "approved",
      proposedBy: userId,
      decidedBy: userId,
      decidedAt: new Date(),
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
    const fields = await db
      .select({ id: tableFields.id })
      .from(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    const fieldIds = fields.map((row) => row.id);
    if (fieldIds.length > 0) {
      await db
        .delete(tableFieldValues)
        .where(inArray(tableFieldValues.tableFieldId, fieldIds));
    }
    await db.delete(datasets).where(eq(datasets.catalogId, catalogId));
    await db.delete(tableFields).where(eq(tableFields.catalogId, catalogId));
    await db
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.proposedBy, userId));
    await db.delete(catalogTables).where(eq(catalogTables.id, tableId));
    await db.delete(catalogs).where(eq(catalogs.id, catalogId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("names the duplicated input in 409 conflicts and lists every bad code on a type change", async () => {
    const request = authRequest("http://localhost/x");
    const field = await createTableField(request, {
      catalogId,
      body: {
        field_definition_id: definitionId,
        catalog_table_id: tableId,
        data_type: "text",
        fill_mode: "options",
      },
    });

    // Same library field twice in one table → conflict pointing at field_definition_id.
    const duplicateField = await createTableField(request, {
      catalogId,
      body: {
        field_definition_id: definitionId,
        catalog_table_id: tableId,
        data_type: "text",
      },
    }).catch((error: unknown) => error);
    expect(duplicateField).toBeInstanceOf(ConflictError);
    expect((duplicateField as ConflictError).fieldErrors).toEqual([
      { path: "field_definition_id", message: "Already in this table" },
    ]);

    for (const code of ["10", "A1", "B2"]) {
      await createTableFieldValue(request, {
        catalogId,
        fieldId: field.id,
        body: { code, label_he: code },
      });
    }
    const duplicateValue = await createTableFieldValue(request, {
      catalogId,
      fieldId: field.id,
      body: { code: "10", label_he: "again" },
    }).catch((error: unknown) => error);
    expect(duplicateValue).toBeInstanceOf(ConflictError);
    expect((duplicateValue as ConflictError).fieldErrors).toEqual([
      { path: "code", message: "Already exists" },
    ]);

    const typeChange = await patchTableField(
      authRequest("http://localhost/x", {
        method: "PATCH",
        headers: { "If-Match": String(field.row_version) },
      }),
      { catalogId, fieldId: field.id, body: { data_type: "short" } },
    ).catch((error: unknown) => error);
    expect(typeChange).toBeInstanceOf(ValidationError);
    expect((typeChange as ValidationError).fieldErrors).toEqual([
      { path: "data_type", message: "Invalid code: A1" },
      { path: "data_type", message: "Invalid code: B2" },
    ]);
  });

  it("does not list another catalog's table fields through this catalog's path", async () => {
    const otherCatalogId = createSystemId("CAT");
    const otherTableId = createSystemId("CTB");
    await db.insert(catalogs).values({
      id: otherCatalogId,
      key: `it_other_${suffix}`,
      alias: `it_other_${suffix}`,
      displayName: `it_other_${suffix}`,
    });
    await db.insert(catalogTables).values({
      id: otherTableId,
      catalogId: otherCatalogId,
      key: "streets",
      alias: "streets",
      displayName: "streets",
    });
    try {
      const failure = await listTableFields(authRequest("http://localhost/x"), {
        catalogId,
        catalogTableId: otherTableId,
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(NotFoundError);
    } finally {
      await db.delete(catalogTables).where(eq(catalogTables.id, otherTableId));
      await db.delete(catalogs).where(eq(catalogs.id, otherCatalogId));
    }
  });

  it("refuses a type change that rule links no longer fit", async () => {
    const request = authRequest("http://localhost/x");
    const boolDefId = createSystemId("FLD");
    const ruleId = createSystemId("RUL");
    await db.insert(fieldDefinitions).values({
      id: boolDefId,
      key: `flag_${suffix}`,
      labelHe: "דגל",
      status: "approved",
      proposedBy: userId,
      decidedBy: userId,
      decidedAt: new Date(),
    });
    const field = await createTableField(request, {
      catalogId,
      body: {
        field_definition_id: boolDefId,
        catalog_table_id: tableId,
        data_type: "bool",
      },
    });
    await db.insert(rules).values({
      id: ruleId,
      name: `bool-only-${ruleId}`,
      action: "check",
      type: "regex",
      applicableTypes: ["bool"],
    });
    const linkId = createSystemId("FRL");
    await db.insert(fieldRules).values({
      id: linkId,
      catalogId,
      ruleId,
      tableFieldId: field.id,
      action: "check",
      severity: "error",
      params: { pattern: "^(true|false)$" },
      conditions: [],
    });
    const failure = await patchTableField(
      authRequest("http://localhost/x", {
        method: "PATCH",
        headers: { "If-Match": String(field.row_version) },
      }),
      { catalogId, fieldId: field.id, body: { data_type: "text" } },
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ValidationError);
    const paths = ((failure as ValidationError).fieldErrors ?? []).map(
      (item) => item.path,
    );
    expect(paths).toContain(`field_rules.${linkId}`);

    await db.delete(fieldRules).where(eq(fieldRules.id, linkId));
    await db.delete(rules).where(eq(rules.id, ruleId));
  });

  it("refuses to add a field that is not approved yet", async () => {
    const proposedId = createSystemId("FLD");
    await db.insert(fieldDefinitions).values({
      id: proposedId,
      key: `prop_${suffix}`,
      labelHe: "מוצע",
      status: "proposed",
      proposedBy: userId,
      proposedForCatalogId: catalogId,
    });

    const failure = await createTableField(authRequest("http://localhost/x"), {
      catalogId,
      body: {
        field_definition_id: proposedId,
        catalog_table_id: tableId,
        data_type: "text",
      },
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ValidationError);
    expect((failure as ValidationError).fieldErrors).toEqual([
      { path: "field_definition_id", message: "Must be approved" },
    ]);
  });

  it("warns about datasets and lets a confirmed structure change through", async () => {
    const request = authRequest("http://localhost/x");
    const [field] = await db
      .select()
      .from(tableFields)
      .where(eq(tableFields.catalogId, catalogId));
    await db.insert(datasets).values({
      id: createSystemId("DST"),
      catalogId,
      name: `it-editor-${suffix}`,
      createdBy: userId,
    });
    const deleteRequest = () =>
      authRequest("http://localhost/x", {
        method: "DELETE",
        headers: { "If-Match": String(field?.rowVersion ?? 1) },
      });

    const warning = await deleteTableField(deleteRequest(), {
      catalogId,
      fieldId: field?.id ?? "",
    }).catch((error: unknown) => error);
    expect(warning).toBeInstanceOf(ConflictError);
    expect((warning as ConflictError).fieldErrors).toEqual([
      { path: "confirm_structure_change", message: "datasets_exist" },
    ]);

    const addition = await createTableField(request, {
      catalogId,
      confirmStructureChange: true,
      body: {
        field_definition_id: definitionId,
        catalog_table_id: tableId,
        data_type: "text",
      },
    }).catch((error: unknown) => error);
    expect(addition).toBeInstanceOf(ConflictError);
    expect((addition as ConflictError).fieldErrors).toEqual([
      { path: "field_definition_id", message: "Already in this table" },
    ]);

    await deleteTableField(deleteRequest(), {
      catalogId,
      fieldId: field?.id ?? "",
      confirmStructureChange: true,
    });
    const remaining = await db
      .select()
      .from(tableFields)
      .where(eq(tableFields.id, field?.id ?? ""));
    expect(remaining).toHaveLength(0);
  });
});
