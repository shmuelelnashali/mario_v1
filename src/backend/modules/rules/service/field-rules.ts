import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";
import {
  assertConditionValues,
  getCatalogTable,
} from "@/modules/catalog/public";
import {
  findTableFieldById,
  type TableFieldRef,
} from "@/modules/standards/public";

import * as repository from "../repository";
import type { FieldRuleRow, RuleRow } from "../repository";
import type {
  CreateFieldRuleBody,
  FieldRuleDto,
  PatchFieldRuleBody,
} from "../schemas";
import {
  assertCheckFitsField,
  assertFieldRuleParams,
  assertRangeFitsField,
  assertFillFitsField,
} from "./link-checks";
import {
  assertCanEditCatalogSchema,
  assertCanViewCatalog,
  requireActor,
  requireEditableCatalog,
  requireIfMatch,
  requireReadableCatalog,
  throwStaleWrite,
  toFieldRuleDto,
} from "./shared";

type CatalogScope = { catalogId: string };
type LinkScope = CatalogScope & { id: string };

export async function listFieldRules(
  request: Request,
  input: CatalogScope & {
    action?: "fill" | "check";
    catalogTableId?: string;
    tableFieldId?: string;
  },
): Promise<FieldRuleDto[]> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  const rows = await repository.listFieldRulesForCatalog(input);
  return rows.map(toFieldRuleDto);
}

export async function getFieldRule(
  request: Request,
  input: LinkScope,
): Promise<FieldRuleDto> {
  const { snap } = await requireActor(request);
  assertCanViewCatalog(snap, input.catalogId);
  await requireReadableCatalog(input.catalogId);
  return toFieldRuleDto(await requireLink(input));
}

export async function createFieldRule(
  request: Request,
  input: CatalogScope & { body: CreateFieldRuleBody },
): Promise<FieldRuleDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);

  const { body } = input;
  const field = await requireFieldInCatalog(
    input.catalogId,
    body.table_field_id,
  );
  const rule = body.rule_id
    ? await requireRule(body.rule_id, body.action)
    : null;
  const params = body.params ?? {};
  validateLink({
    action: body.action,
    sourceKind: body.source_kind ?? null,
    rule,
    params,
    field,
  });

  assertConditionValues(body.conditions ?? []);
  const row = await withManageUow((tx) =>
    repository.insertFieldRule(
      {
        id: createSystemId("FRL"),
        catalogId: input.catalogId,
        tableFieldId: body.table_field_id,
        action: body.action,
        ruleId: body.rule_id ?? null,
        sourceKind: body.action === "fill" ? (body.source_kind ?? null) : null,
        params,
        conditions: body.conditions ?? [],
        rank: body.rank ?? 0,
        writeMode: body.action === "fill" ? defaultWriteMode(body) : null,
        severity: body.action === "check" ? (body.severity ?? "error") : null,
        isActive: body.is_active ?? true,
      },
      tx,
    ),
  );
  return toFieldRuleDto(row);
}

export async function patchFieldRule(
  request: Request,
  input: LinkScope & { body: PatchFieldRuleBody },
): Promise<FieldRuleDto> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  const existing = await requireLink(input);
  const { body } = input;
  assertPatchFitsAction(existing, body);

  const field = await requireFieldInCatalog(
    input.catalogId,
    existing.table_field_id,
  );
  const ruleId = body.rule_id ?? existing.rule_id;
  const rule = ruleId ? await requireRule(ruleId, existing.action) : null;
  validateLink({
    action: existing.action,
    sourceKind: existing.source_kind,
    rule,
    params: body.params ?? existing.params,
    field,
  });
  const expectedRowVersion = requireIfMatch(request);

  if (body.conditions !== undefined) assertConditionValues(body.conditions);
  const row = await withManageUow((tx) =>
    repository.updateFieldRule(
      {
        id: input.id,
        catalogId: input.catalogId,
        expectedRowVersion,
        ruleId: body.rule_id,
        params: body.params,
        conditions: body.conditions,
        rank: body.rank,
        writeMode: body.write_mode,
        severity: body.severity,
        isActive: body.is_active,
      },
      tx,
    ),
  );
  if (!row) throwStaleWrite();
  return toFieldRuleDto(row);
}

export async function deleteFieldRule(
  request: Request,
  input: LinkScope,
): Promise<void> {
  const { snap } = await requireActor(request);
  assertCanEditCatalogSchema(snap, input.catalogId);
  await requireEditableCatalog(input.catalogId);
  await requireLink(input);
  const hasDeleted = await withManageUow((tx) =>
    repository.deleteFieldRule(input, tx),
  );
  if (!hasDeleted) throw new NotFoundError("Field rule not found");
}

function defaultWriteMode(
  body: CreateFieldRuleBody,
): "only_empty" | "overwrite" {
  if (body.source_kind === "bool") return "overwrite";
  return body.write_mode ?? "only_empty";
}

async function requireLink(input: LinkScope): Promise<FieldRuleRow> {
  const row = await repository.findFieldRuleById(input);
  if (!row) throw new NotFoundError("Field rule not found");
  return row;
}

async function requireRule(
  ruleId: string,
  action: FieldRuleRow["action"],
): Promise<RuleRow> {
  const rule = await repository.findRuleById(ruleId);
  if (!rule) throw new NotFoundError("Rule not found");
  if (rule.action !== action) {
    throw new ValidationError("Rule action does not match the field rule", [
      { path: "rule_id", message: `Expected a ${action} rule` },
    ]);
  }
  return rule;
}

async function requireFieldInCatalog(
  catalogId: string,
  tableFieldId: string,
): Promise<TableFieldRef> {
  const field = await findTableFieldById(tableFieldId);
  if (!field || field.catalog_id !== catalogId) {
    throw new NotFoundError("Table field not found");
  }
  const table = await getCatalogTable(catalogId, field.catalog_table_id);
  if (!table || !table.is_active) {
    throw new NotFoundError("Catalog table not found");
  }
  if (field.is_id) {
    throw new ValidationError("Cannot link rules to identity fields", [
      { path: "table_field_id", message: "Identity fields are not allowed" },
    ]);
  }
  return field;
}

function assertPatchFitsAction(
  existing: FieldRuleRow,
  body: PatchFieldRuleBody,
): void {
  const reject = (path: string, message: string): never => {
    throw new ValidationError(message, [{ path, message }]);
  };
  if (existing.action === "fill") {
    if (body.severity !== undefined) reject("severity", "Only for checks");
    if (body.rule_id !== undefined && existing.source_kind !== "rule") {
      reject("rule_id", "Only for fills that use a library rule");
    }
    if (body.write_mode === "only_empty" && existing.source_kind === "bool") {
      reject("write_mode", "Boolean output always overwrites");
    }
    return;
  }
  if (body.write_mode !== undefined) reject("write_mode", "Only for fills");
}

function validateLink(input: {
  action: FieldRuleRow["action"];
  sourceKind: FieldRuleRow["source_kind"];
  rule: RuleRow | null;
  params: Record<string, unknown>;
  field: TableFieldRef;
}): void {
  const { action, sourceKind, rule, params, field } = input;
  assertFieldRuleParams({ action, sourceKind, rule, params });
  if (action === "check" && rule) {
    assertCheckFitsField(rule, field);
    assertRangeFitsField(rule, params, field);
  }
  if (action === "fill" && sourceKind) {
    assertFillFitsField({ sourceKind, params, rule }, field);
  }
}
