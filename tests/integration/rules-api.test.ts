import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { loadConfig } from "@/core/config";
import { getManageDb } from "@/core/db/manage";
import {
  catalogTables,
  catalogs,
  fieldDefinitions,
  fieldRules,
  rules,
  tableFields,
  tableRoutes,
  users,
} from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import { ACCESS_COOKIE, issueAccessToken } from "@/core/security";
import { listFieldRuleIssuesForFieldType } from "@/modules/rules/public";
import { rulesRouter } from "@/modules/rules/router";

type Json = Record<string, unknown>;

/** Library rules, field rules and table routes through the real router, service and DB. */
describe("rules API", () => {
  const suffix = createSystemId("IT").toLowerCase();
  const userId = createSystemId("USR");
  const catalogId = createSystemId("CAT");
  const otherCatalogId = createSystemId("CAT");
  const tableId = createSystemId("CTB");
  const otherTableId = createSystemId("CTB");
  const textFieldId = createSystemId("TFD");
  const shortFieldId = createSystemId("TFD");
  const idFieldId = createSystemId("TFD");
  const otherFieldId = createSystemId("TFD");
  const defs = {
    text: createSystemId("FLD"),
    short: createSystemId("FLD"),
    id: createSystemId("FLD"),
    other: createSystemId("FLD"),
  };
  const defIds = Object.values(defs);
  const createdRuleIds: string[] = [];
  let db: ReturnType<typeof getManageDb>;
  let cookie = "";
  /** The regex check rule created first; field rules link to it. */
  let checkRuleId = "";

  function call(
    method: string,
    path: string,
    options: { body?: Json; ifMatch?: number | string } = {},
  ): Request {
    const headers: Record<string, string> = { cookie };
    if (options.body) headers["content-type"] = "application/json";
    if (options.ifMatch !== undefined) {
      headers["if-match"] = String(options.ifMatch);
    }
    return new Request(`http://localhost${path}`, {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  }

  async function read(
    response: Response,
  ): Promise<{ status: number; body: Json }> {
    return { status: response.status, body: (await response.json()) as Json };
  }

  async function createRule(
    body: Json,
  ): Promise<{ status: number; body: Json }> {
    const result = await read(
      await rulesRouter.createRule(call("POST", "/api/rules", { body })),
    );
    if (result.status === 201) createdRuleIds.push(String(result.body.id));
    return result;
  }

  async function createLink(
    body: Json,
  ): Promise<{ status: number; body: Json }> {
    return read(
      await rulesRouter.createFieldRule(
        call("POST", `/api/catalogs/${catalogId}/field-rules`, { body }),
        catalogId,
      ),
    );
  }

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-rules-api-${suffix}@example.com`,
      passwordHash: "x",
      displayName: "IT Rules API",
      isSuperAdmin: true,
    });
    await db.insert(catalogs).values([
      { id: catalogId, key: `it-ra-${suffix}`, displayName: "a", alias: "a" },
      {
        id: otherCatalogId,
        key: `it-rb-${suffix}`,
        displayName: "b",
        alias: "b",
      },
    ]);
    await db.insert(catalogTables).values([
      {
        id: tableId,
        catalogId,
        key: "roads",
        displayName: "roads",
        alias: "roads",
      },
      {
        id: otherTableId,
        catalogId: otherCatalogId,
        key: "roads",
        displayName: "roads",
        alias: "roads",
      },
    ]);
    const clean = suffix.replace(/[^a-z0-9]/g, "");
    await db.insert(fieldDefinitions).values(
      defIds.map((id, index) => ({
        id,
        key: `it_ra${index}_${clean}`.slice(0, 40),
        labelHe: `שדה ${index}`,
        status: "approved",
        proposedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
      })),
    );
    await db.insert(tableFields).values([
      {
        id: textFieldId,
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: defs.text,
        dataType: "text",
        physicalName: "name",
      },
      {
        id: shortFieldId,
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: defs.short,
        dataType: "short",
        physicalName: "lanes",
      },
      {
        id: idFieldId,
        catalogId,
        catalogTableId: tableId,
        fieldDefinitionId: defs.id,
        dataType: "guid",
        physicalName: "roads_id",
        isId: true,
      },
      {
        id: otherFieldId,
        catalogId: otherCatalogId,
        catalogTableId: otherTableId,
        fieldDefinitionId: defs.other,
        dataType: "text",
        physicalName: "name",
      },
    ]);
    const { authJwtSecret } = loadConfig();
    const token = await issueAccessToken(
      { sub: userId, tokenVersion: 0 },
      authJwtSecret,
    );
    cookie = `${ACCESS_COOKIE}=${token}`;
  });

  afterAll(async () => {
    for (const id of [catalogId, otherCatalogId]) {
      await db.delete(fieldRules).where(eq(fieldRules.catalogId, id));
      await db.delete(tableRoutes).where(eq(tableRoutes.catalogId, id));
    }
    if (createdRuleIds.length > 0) {
      await db.delete(rules).where(inArray(rules.id, createdRuleIds));
    }
    await db
      .delete(tableFields)
      .where(inArray(tableFields.catalogId, [catalogId, otherCatalogId]));
    await db
      .delete(catalogTables)
      .where(inArray(catalogTables.catalogId, [catalogId, otherCatalogId]));
    await db
      .delete(catalogs)
      .where(inArray(catalogs.id, [catalogId, otherCatalogId]));
    await db
      .delete(fieldDefinitions)
      .where(inArray(fieldDefinitions.id, defIds));
    await db.delete(users).where(eq(users.id, userId));
  });

  describe("library rules", () => {
    let regexRule: Json = {};

    it("creates a check and a transform fill, deriving the fill's field types", async () => {
      const check = await createRule({
        name: `it-phone-${suffix}`,
        action: "check",
        type: "regex",
        default_params: { pattern: "^\\d{9,10}$" },
        applicable_types: ["text"],
      });
      expect(check.status).toBe(201);
      regexRule = check.body;
      checkRuleId = String(check.body.id);
      expect(regexRule.row_version).toBe(1);

      const fill = await createRule({
        name: `it-upper-${suffix}`,
        action: "fill",
        type: "transform",
        transform_key: "to_upper",
        applicable_types: ["short"],
      });
      expect(fill.status).toBe(201);
      // The requested ["short"] is ignored: a fill's types come from the transform output.
      expect(fill.body.applicable_types).toContain("text");
      expect(fill.body.applicable_types).not.toEqual(["short"]);
    });

    it("rejects a duplicate name", async () => {
      const again = await createRule({
        name: `it-phone-${suffix}`,
        action: "check",
        type: "regex",
      });
      expect(again.status).toBe(409);
    });

    it("rejects an unknown transform", async () => {
      const unknown = await createRule({
        name: `it-unknown-${suffix}`,
        action: "check",
        type: "transform",
        transform_key: "no_such_transform",
      });
      expect(unknown.status).toBe(422);
    });

    it("creates the shared required rule once and returns it afterwards", async () => {
      const first = await createRule({
        name: `it-required-${suffix}`,
        action: "check",
        type: "required",
      });
      expect([200, 201]).toContain(first.status);
      const second = await createRule({
        name: `it-required-other-${suffix}`,
        action: "check",
        type: "required",
      });
      expect(second.status).toBe(200);
      expect(second.body.id).toBe(first.body.id);
    });

    it("requires If-Match and detects stale writes", async () => {
      const id = String(regexRule.id);
      const path = `/api/rules/${id}`;
      const body = { description: "phones" };
      const missing = await read(
        await rulesRouter.patchRule(call("PATCH", path, { body }), id),
      );
      expect(missing.status).toBe(422);
      const stale = await read(
        await rulesRouter.patchRule(
          call("PATCH", path, { body, ifMatch: 99 }),
          id,
        ),
      );
      expect(stale.status).toBe(412);
      const updated = await read(
        await rulesRouter.patchRule(
          call("PATCH", path, { body, ifMatch: 1 }),
          id,
        ),
      );
      expect(updated.status).toBe(200);
      expect(updated.body.row_version).toBe(2);
      expect(updated.body.description).toBe("phones");
    });

    it("does not let a fill rule's field types be set by hand", async () => {
      const fill = await read(
        await rulesRouter.listRules(call("GET", "/api/rules?action=fill")),
      );
      const upper = (fill.body.items as Json[]).find(
        (item) => item.name === `it-upper-${suffix}`,
      );
      expect(upper).toBeDefined();
      const id = String(upper?.id);
      const patched = await read(
        await rulesRouter.patchRule(
          call("PATCH", `/api/rules/${id}`, {
            body: { applicable_types: ["short"] },
            ifMatch: 1,
          }),
          id,
        ),
      );
      expect(patched.status).toBe(422);
    });

    it("lists by action and copies a rule", async () => {
      const checks = await read(
        await rulesRouter.listRules(call("GET", "/api/rules?action=check")),
      );
      expect(
        (checks.body.items as Json[]).every((item) => item.action === "check"),
      ).toBe(true);
      const id = String(regexRule.id);
      const copied = await read(
        await rulesRouter.copyRule(call("POST", `/api/rules/${id}/copy`), id),
      );
      expect(copied.status).toBe(201);
      createdRuleIds.push(String(copied.body.id));
      expect(copied.body.name).toBe(`it-phone-${suffix} (copy)`);
    });
  });

  describe("field rules", () => {
    it("creates inline fills with defaults and checks with severity error", async () => {
      const fill = await createLink({
        table_field_id: textFieldId,
        action: "fill",
        source_kind: "fixed",
        params: { value: "main" },
      });
      expect(fill.status).toBe(201);
      expect(fill.body).toMatchObject({
        write_mode: "only_empty",
        severity: null,
        rule_id: null,
        is_active: true,
      });

      const ruleId = checkRuleId;
      const check = await createLink({
        table_field_id: textFieldId,
        action: "check",
        rule_id: ruleId,
      });
      expect(check.status).toBe(201);
      expect(check.body).toMatchObject({ severity: "error", write_mode: null });
    });

    it("links a boolean output with overwrite", async () => {
      const bool = await createLink({
        table_field_id: textFieldId,
        action: "fill",
        source_kind: "bool",
        params: { otherwise: "false" },
        conditions: [{ on: "raw:type", op: "equals", value: "a" }],
      });
      expect(bool.status).toBe(201);
      expect(bool.body.write_mode).toBe("overwrite");
    });

    it("rejects values that do not fit the field type", async () => {
      const bad = await createLink({
        table_field_id: shortFieldId,
        action: "fill",
        source_kind: "fixed",
        params: { value: "not-a-number" },
      });
      expect(bad.status).toBe(422);
    });

    it("takes number bounds on a number field's range, and refuses a date", async () => {
      const range = await createRule({
        name: `it-range-${suffix}`,
        action: "check",
        type: "range",
        applicable_types: ["short"],
      });
      expect(range.status).toBe(201);
      const link = (params: Json) =>
        createLink({
          table_field_id: shortFieldId,
          action: "check",
          rule_id: String(range.body.id),
          params,
        });

      const dated = await link({ max: "2024-01-01" });
      expect(dated.status).toBe(422);
      expect(JSON.stringify(dated.body)).toContain("params.max");
      expect((await link({ min: 9, max: 1 })).status).toBe(422);

      const good = await link({ min: 1, max: 40 });
      expect(good.status).toBe(201);
      await rulesRouter.deleteFieldRule(
        call(
          "DELETE",
          `/api/catalogs/${catalogId}/field-rules/${String(good.body.id)}`,
        ),
        { catalogId, id: String(good.body.id) },
      );
    });

    it("rejects a check whose rule does not apply to the field type", async () => {
      const mismatch = await createLink({
        table_field_id: shortFieldId,
        action: "check",
        rule_id: checkRuleId,
      });
      expect(mismatch.status).toBe(422);
    });

    it("rejects a rule of the other action", async () => {
      const wrong = await createLink({
        table_field_id: textFieldId,
        action: "fill",
        source_kind: "rule",
        rule_id: checkRuleId,
      });
      expect(wrong.status).toBe(422);
    });

    it("refuses identity fields and fields of another catalog", async () => {
      const identity = await createLink({
        table_field_id: idFieldId,
        action: "fill",
        source_kind: "fixed",
        params: { value: "x" },
      });
      expect(identity.status).toBe(422);
      const foreign = await createLink({
        table_field_id: otherFieldId,
        action: "fill",
        source_kind: "fixed",
        params: { value: "x" },
      });
      expect(foreign.status).toBe(404);
    });

    it("patches with If-Match and keeps checks and fills apart", async () => {
      const created = await createLink({
        table_field_id: textFieldId,
        action: "check",
        rule_id: checkRuleId,
        severity: "warning",
      });
      const id = String(created.body.id);
      const path = `/api/catalogs/${catalogId}/field-rules/${id}`;
      const scope = { catalogId, id };
      const patched = await read(
        await rulesRouter.patchFieldRule(
          call("PATCH", path, {
            body: { severity: "error", is_active: false },
            ifMatch: 1,
          }),
          scope,
        ),
      );
      expect(patched.status).toBe(200);
      expect(patched.body).toMatchObject({
        severity: "error",
        is_active: false,
        row_version: 2,
      });
      const wrongField = await read(
        await rulesRouter.patchFieldRule(
          call("PATCH", path, {
            body: { write_mode: "overwrite" },
            ifMatch: 2,
          }),
          scope,
        ),
      );
      expect(wrongField.status).toBe(422);
      const stale = await read(
        await rulesRouter.patchFieldRule(
          call("PATCH", path, { body: { rank: 3 }, ifMatch: 1 }),
          scope,
        ),
      );
      expect(stale.status).toBe(412);
    });

    it("filters the list and blocks deleting a rule that is in use", async () => {
      const checks = await read(
        await rulesRouter.listFieldRules(
          call(
            "GET",
            `/api/catalogs/${catalogId}/field-rules?action=check&table_id=${tableId}`,
          ),
          catalogId,
        ),
      );
      const items = checks.body.items as Json[];
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((item) => item.action === "check")).toBe(true);

      const ruleId = checkRuleId;
      const blocked = await read(
        await rulesRouter.deleteRule(
          call("DELETE", `/api/rules/${ruleId}`),
          ruleId,
        ),
      );
      expect(blocked.status).toBe(409);
    });

    it("reports links that no longer fit a new field type", async () => {
      await createLink({
        table_field_id: shortFieldId,
        action: "fill",
        source_kind: "fixed",
        params: { value: "12" },
      });
      const clean = await listFieldRuleIssuesForFieldType({
        catalogId,
        tableFieldId: shortFieldId,
        dataType: "short",
        typeParams: {},
      });
      expect(clean).toHaveLength(0);
      const issues = await listFieldRuleIssuesForFieldType({
        catalogId,
        tableFieldId: shortFieldId,
        dataType: "date",
        typeParams: {},
      });
      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toMatch(/^field_rules\./);
    });

    it("deletes a field rule", async () => {
      const created = await createLink({
        table_field_id: textFieldId,
        action: "fill",
        source_kind: "field",
        params: { field_key: "name" },
      });
      const id = String(created.body.id);
      const scope = { catalogId, id };
      const path = `/api/catalogs/${catalogId}/field-rules/${id}`;
      const removed = await read(
        await rulesRouter.deleteFieldRule(call("DELETE", path), scope),
      );
      expect(removed.status).toBe(200);
      const gone = await read(
        await rulesRouter.getFieldRule(call("GET", path), scope),
      );
      expect(gone.status).toBe(404);
    });
  });

  describe("table routes", () => {
    const base = `/api/catalogs/${catalogId}/table-routes`;

    it("creates, patches and deletes a route", async () => {
      const created = await read(
        await rulesRouter.createTableRoute(
          call("POST", base, {
            body: {
              catalog_table_id: tableId,
              name: "roads",
              conditions: [{ on: "raw:type", op: "equals", value: "road" }],
              rank: 2,
            },
          }),
          catalogId,
        ),
      );
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ is_active: true, rank: 2 });
      const id = String(created.body.id);
      const scope = { catalogId, id };

      const patched = await read(
        await rulesRouter.patchTableRoute(
          call("PATCH", `${base}/${id}`, {
            body: { is_active: false, conditions: [] },
            ifMatch: 1,
          }),
          scope,
        ),
      );
      expect(patched.status).toBe(200);
      expect(patched.body).toMatchObject({ is_active: false, row_version: 2 });

      const removed = await read(
        await rulesRouter.deleteTableRoute(
          call("DELETE", `${base}/${id}`),
          scope,
        ),
      );
      expect(removed.status).toBe(200);
    });

    it("takes an order condition, and refuses one that is no number or date", async () => {
      const create = async (conditions: Json[]) =>
        read(
          await rulesRouter.createTableRoute(
            call("POST", base, {
              body: { catalog_table_id: tableId, conditions },
            }),
            catalogId,
          ),
        );

      const good = await create([
        { on: "raw:width", op: "between", value: "4|12" },
        { on: "raw:built", op: "gte", value: "2000-01-01" },
      ]);
      expect(good.status).toBe(201);

      const bad = await create([{ on: "raw:width", op: "gt", value: "wide" }]);
      expect(bad.status).toBe(422);
      expect(JSON.stringify(bad.body)).toContain("conditions.0.value");

      const reversed = await create([
        { on: "raw:width", op: "between", value: "12|4" },
      ]);
      expect(reversed.status).toBe(422);

      await rulesRouter.deleteTableRoute(
        call("DELETE", `${base}/${String(good.body.id)}`),
        { catalogId, id: String(good.body.id) },
      );
    });

    it("refuses a target table of another catalog", async () => {
      const foreign = await read(
        await rulesRouter.createTableRoute(
          call("POST", base, { body: { catalog_table_id: otherTableId } }),
          catalogId,
        ),
      );
      expect(foreign.status).toBe(404);
    });
  });
});
