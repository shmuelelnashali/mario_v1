import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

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

type PgFault = { code?: string; constraint?: string };

/** The Postgres error behind a Drizzle query error, as `code constraint`. */
async function violation(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    let current: unknown = error;
    for (let depth = 0; depth < 4 && current; depth += 1) {
      const fault = current as PgFault & { cause?: unknown };
      if (typeof fault.code === "string") {
        return `${fault.code} ${fault.constraint ?? ""}`.trim();
      }
      current = fault.cause;
    }
    return "unknown error";
  }
  return "ok";
}

const CHECK = "23514";
const FK = "23503";
const UNIQUE = "23505";

/** Constraints of rules, field_rules and table_routes (the simplified rules model). */
describe("rules schema constraints", () => {
  const suffix = createSystemId("IT").toLowerCase();
  const userId = createSystemId("USR");
  const catalogA = createSystemId("CAT");
  const catalogB = createSystemId("CAT");
  const tableA = createSystemId("CTB");
  const tableB = createSystemId("CTB");
  const fieldDefId = createSystemId("FLD");
  const fieldA = createSystemId("TFD");
  const fieldB = createSystemId("TFD");
  const regexRuleId = createSystemId("RUL");
  const transformRuleId = createSystemId("RUL");
  const createdRuleIds = [regexRuleId, transformRuleId];
  let db: ReturnType<typeof getManageDb>;

  const checkLink = (overrides: Record<string, unknown> = {}) => ({
    id: createSystemId("FRL"),
    catalogId: catalogA,
    tableFieldId: fieldA,
    action: "check",
    ruleId: regexRuleId,
    severity: "error",
    ...overrides,
  });
  const fillLink = (overrides: Record<string, unknown> = {}) => ({
    id: createSystemId("FRL"),
    catalogId: catalogA,
    tableFieldId: fieldA,
    action: "fill",
    sourceKind: "fixed",
    params: { value: "x" },
    writeMode: "only_empty",
    ...overrides,
  });

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-rules-${suffix}@example.com`,
      passwordHash: "x",
      displayName: "IT Rules Schema",
    });
    await db.insert(catalogs).values([
      {
        id: catalogA,
        key: `it-rules-a-${suffix}`,
        displayName: "a",
        alias: "a",
      },
      {
        id: catalogB,
        key: `it-rules-b-${suffix}`,
        displayName: "b",
        alias: "b",
      },
    ]);
    await db.insert(catalogTables).values([
      {
        id: tableA,
        catalogId: catalogA,
        key: "roads",
        displayName: "roads",
        alias: "roads",
      },
      {
        id: tableB,
        catalogId: catalogB,
        key: "roads",
        displayName: "roads",
        alias: "roads",
      },
    ]);
    await db.insert(fieldDefinitions).values({
      id: fieldDefId,
      key: `it_rules_${suffix.replace(/[^a-z0-9]/g, "")}`.slice(0, 40),
      labelHe: "שדה",
      status: "approved",
      proposedBy: userId,
      decidedBy: userId,
      decidedAt: new Date(),
    });
    await db.insert(tableFields).values([
      {
        id: fieldA,
        catalogId: catalogA,
        catalogTableId: tableA,
        fieldDefinitionId: fieldDefId,
        dataType: "text",
        physicalName: "name",
      },
      {
        id: fieldB,
        catalogId: catalogB,
        catalogTableId: tableB,
        fieldDefinitionId: fieldDefId,
        dataType: "text",
        physicalName: "name",
      },
    ]);
    await db.insert(rules).values([
      {
        id: regexRuleId,
        name: `it-regex-${suffix}`,
        action: "check",
        type: "regex",
        defaultParams: { pattern: "^\\d+$" },
        applicableTypes: ["text"],
      },
      {
        id: transformRuleId,
        name: `it-upper-${suffix}`,
        action: "fill",
        type: "transform",
        transformKey: "to_upper",
        applicableTypes: ["text"],
      },
    ]);
  });

  afterAll(async () => {
    await db.delete(fieldRules).where(eq(fieldRules.catalogId, catalogA));
    await db.delete(fieldRules).where(eq(fieldRules.catalogId, catalogB));
    await db.delete(tableRoutes).where(eq(tableRoutes.catalogId, catalogA));
    await db.delete(rules).where(inArray(rules.id, createdRuleIds));
    await db
      .delete(tableFields)
      .where(inArray(tableFields.id, [fieldA, fieldB]));
    await db
      .delete(catalogTables)
      .where(inArray(catalogTables.id, [tableA, tableB]));
    await db.delete(catalogs).where(inArray(catalogs.id, [catalogA, catalogB]));
    await db
      .delete(fieldDefinitions)
      .where(eq(fieldDefinitions.id, fieldDefId));
    await db.delete(users).where(eq(users.id, userId));
  });

  describe("rules", () => {
    it("keeps library fills to transforms only", async () => {
      expect(
        await violation(() =>
          db.insert(rules).values({
            id: createSystemId("RUL"),
            name: `it-bad-fill-${suffix}`,
            action: "fill",
            type: "regex",
          }),
        ),
      ).toBe(`${CHECK} rules_fill_transform_chk`);
    });

    it("requires transform_key exactly for transform rules", async () => {
      expect(
        await violation(() =>
          db.insert(rules).values({
            id: createSystemId("RUL"),
            name: `it-no-key-${suffix}`,
            action: "check",
            type: "transform",
          }),
        ),
      ).toBe(`${CHECK} rules_transform_key_chk`);
      expect(
        await violation(() =>
          db.insert(rules).values({
            id: createSystemId("RUL"),
            name: `it-stray-key-${suffix}`,
            action: "check",
            type: "regex",
            transformKey: "trim_text",
          }),
        ),
      ).toBe(`${CHECK} rules_transform_key_chk`);
    });

    it("rejects duplicate names", async () => {
      expect(
        await violation(() =>
          db.insert(rules).values({
            id: createSystemId("RUL"),
            name: `it-regex-${suffix}`,
            action: "check",
            type: "regex",
          }),
        ),
      ).toBe(`${UNIQUE} rules_name_uidx`);
    });

    it("allows only one required rule", async () => {
      // Rolled back: the shared required rule is global, so other test files
      // that create it must never see this one.
      class Rollback extends Error {}
      const insertRequired = (
        client: Pick<typeof db, "insert">,
        name: string,
      ) =>
        client.insert(rules).values({
          id: createSystemId("RUL"),
          name,
          action: "check",
          type: "required",
        });
      let first = "";
      let second = "";
      await db
        .transaction(async (tx) => {
          first = await violation(() =>
            tx.transaction((sp) => insertRequired(sp, `it-required-${suffix}`)),
          );
          second = await violation(() =>
            tx.transaction((sp) =>
              insertRequired(sp, `it-required-2-${suffix}`),
            ),
          );
          throw new Rollback();
        })
        .catch((error: unknown) => {
          if (!(error instanceof Rollback)) throw error;
        });
      // A required rule may already exist in a shared dev database.
      expect(["ok", `${UNIQUE} rules_required_uidx`]).toContain(first);
      expect(second).toBe(`${UNIQUE} rules_required_uidx`);
    });
  });

  describe("field_rules", () => {
    it("accepts a library check, a library transform fill and an inline fill", async () => {
      expect(
        await violation(() => db.insert(fieldRules).values(checkLink())),
      ).toBe("ok");
      expect(
        await violation(() =>
          db.insert(fieldRules).values(
            fillLink({
              sourceKind: "rule",
              ruleId: transformRuleId,
              params: {},
            }),
          ),
        ),
      ).toBe("ok");
      expect(
        await violation(() => db.insert(fieldRules).values(fillLink())),
      ).toBe("ok");
    });

    it("keeps the rule's action: a check cannot link a fill rule and vice versa", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ ruleId: transformRuleId })),
        ),
      ).toBe(`${FK} field_rules_rule_fk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(
            fillLink({
              sourceKind: "rule",
              ruleId: regexRuleId,
              params: {},
            }),
          ),
        ),
      ).toBe(`${FK} field_rules_rule_fk`);
    });

    it("keeps a link inside its field's catalog", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ catalogId: catalogB })),
        ),
      ).toBe(`${FK} field_rules_field_fk`);
    });

    it("enforces the shape of checks", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ ruleId: null })),
        ),
      ).toBe(`${CHECK} field_rules_check_shape_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ severity: null })),
        ),
      ).toBe(`${CHECK} field_rules_check_shape_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ writeMode: "overwrite" })),
        ),
      ).toBe(`${CHECK} field_rules_check_shape_chk`);
    });

    it("enforces the shape of fills", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(fillLink({ writeMode: null })),
        ),
      ).toBe(`${CHECK} field_rules_fill_shape_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(fillLink({ severity: "error" })),
        ),
      ).toBe(`${CHECK} field_rules_fill_shape_chk`);
      // `rule` source needs a rule; any other source must not carry one.
      expect(
        await violation(() =>
          db.insert(fieldRules).values(fillLink({ sourceKind: "rule" })),
        ),
      ).toBe(`${CHECK} field_rules_fill_rule_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(fillLink({ ruleId: transformRuleId })),
        ),
      ).toBe(`${CHECK} field_rules_fill_rule_chk`);
    });

    it("makes a boolean output always overwrite", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(
            fillLink({
              sourceKind: "bool",
              params: { otherwise: "false" },
              writeMode: "only_empty",
            }),
          ),
        ),
      ).toBe(`${CHECK} field_rules_bool_overwrite_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(
            fillLink({
              sourceKind: "bool",
              params: { otherwise: "false" },
              writeMode: "overwrite",
            }),
          ),
        ),
      ).toBe("ok");
    });

    it("validates enum values, rank and json shapes", async () => {
      expect(
        await violation(() =>
          db.insert(fieldRules).values(fillLink({ sourceKind: "magic" })),
        ),
      ).toBe(`${CHECK} field_rules_source_kind_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ severity: "fatal" })),
        ),
      ).toBe(`${CHECK} field_rules_severity_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ rank: -1 })),
        ),
      ).toBe(`${CHECK} field_rules_rank_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ conditions: {} })),
        ),
      ).toBe(`${CHECK} field_rules_conditions_chk`);
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ params: [] })),
        ),
      ).toBe(`${CHECK} field_rules_params_chk`);
    });

    it("allows the same rule twice on a field (different conditions)", async () => {
      const conditions = [{ on: "raw:type", op: "equals", value: "a", grp: 0 }];
      expect(
        await violation(() =>
          db.insert(fieldRules).values(checkLink({ conditions })),
        ),
      ).toBe("ok");
    });

    it("blocks deleting a rule that is in use", async () => {
      expect(
        await violation(() =>
          db.delete(rules).where(eq(rules.id, regexRuleId)),
        ),
      ).toBe(`${FK} field_rules_rule_fk`);
    });

    it("removes a field's links together with the field", async () => {
      const extraDefId = createSystemId("FLD");
      const extraFieldId = createSystemId("TFD");
      const linkId = createSystemId("FRL");
      await db.insert(fieldDefinitions).values({
        id: extraDefId,
        key: `it_rules_x_${suffix.replace(/[^a-z0-9]/g, "")}`.slice(0, 40),
        labelHe: "שדה נוסף",
        status: "approved",
        proposedBy: userId,
        decidedBy: userId,
        decidedAt: new Date(),
      });
      await db.insert(tableFields).values({
        id: extraFieldId,
        catalogId: catalogA,
        catalogTableId: tableA,
        fieldDefinitionId: extraDefId,
        dataType: "text",
        physicalName: "other",
      });
      await db
        .insert(fieldRules)
        .values(checkLink({ id: linkId, tableFieldId: extraFieldId }));

      await db.delete(tableFields).where(eq(tableFields.id, extraFieldId));

      const left = await db
        .select({ id: fieldRules.id })
        .from(fieldRules)
        .where(eq(fieldRules.id, linkId));
      expect(left).toHaveLength(0);
      await db
        .delete(fieldDefinitions)
        .where(eq(fieldDefinitions.id, extraDefId));
    });
  });

  describe("table_routes", () => {
    const route = (overrides: Record<string, unknown> = {}) => ({
      id: createSystemId("TRT"),
      catalogId: catalogA,
      catalogTableId: tableA,
      conditions: [{ on: "raw:type", op: "equals", value: "road", grp: 0 }],
      ...overrides,
    });

    it("accepts a route, with and without conditions", async () => {
      expect(
        await violation(() => db.insert(tableRoutes).values(route())),
      ).toBe("ok");
      expect(
        await violation(() =>
          db.insert(tableRoutes).values(route({ conditions: [], rank: 99 })),
        ),
      ).toBe("ok");
    });

    it("keeps the target table inside the route's catalog", async () => {
      expect(
        await violation(() =>
          db.insert(tableRoutes).values(route({ catalogTableId: tableB })),
        ),
      ).toBe(`${FK} table_routes_table_fk`);
    });

    it("validates rank and conditions", async () => {
      expect(
        await violation(() =>
          db.insert(tableRoutes).values(route({ rank: -1 })),
        ),
      ).toBe(`${CHECK} table_routes_rank_chk`);
      expect(
        await violation(() =>
          db.insert(tableRoutes).values(route({ conditions: {} })),
        ),
      ).toBe(`${CHECK} table_routes_conditions_chk`);
    });
  });
});
