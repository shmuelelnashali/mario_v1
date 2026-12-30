import "server-only";

import { ConflictError, NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";
import { withManageUow } from "@/core/db/uow";

import * as repository from "../repository";
import type { RuleRow } from "../repository";
import type {
  CreateRuleBody,
  DataTypeName,
  PatchRuleBody,
  RuleDto,
} from "../schemas";
import { assertKnownTransform, defaultApplicableTypes } from "./link-checks";
import {
  assertCanCreateRule,
  assertCanMutateRule,
  isUniqueViolation,
  requireActor,
  requireIfMatch,
  throwStaleWrite,
  toRuleDto,
} from "./shared";

export async function listRules(
  request: Request,
  filter: { action?: "fill" | "check" } = {},
): Promise<RuleDto[]> {
  await requireActor(request);
  const rows = await repository.listRules(filter);
  return rows.map(toRuleDto);
}

export async function getRule(
  request: Request,
  ruleId: string,
): Promise<RuleDto> {
  await requireActor(request);
  const row = await repository.findRuleById(ruleId);
  if (!row) throw new NotFoundError("Rule not found");
  return toRuleDto(row);
}

/**
 * Create a library rule. The shared `required` rule is created lazily: when
 * it already exists it is returned unchanged (`isCreated: false`).
 */
export async function createRule(
  request: Request,
  body: CreateRuleBody,
): Promise<{ rule: RuleDto; isCreated: boolean }> {
  const { snap } = await requireActor(request);
  assertCanCreateRule(snap);

  if (body.type === "required") {
    const existing = await repository.findRuleByType("required");
    if (existing) return { rule: toRuleDto(existing), isCreated: false };
  }
  if (body.transform_key) assertKnownTransform(body.transform_key);

  // Fill rules and `required` have a fixed set of fitting types; others may narrow it.
  const defaults = defaultApplicableTypes({
    action: body.action,
    type: body.type,
    transformKey: body.transform_key ?? null,
  });
  const applicableTypes: DataTypeName[] =
    body.action === "fill" || body.type === "required"
      ? defaults
      : (body.applicable_types ?? defaults);

  try {
    const row = await withManageUow((tx) =>
      repository.insertRule(
        {
          id: createSystemId("RUL"),
          name: body.name,
          description: body.description ?? null,
          action: body.action,
          type: body.type,
          transformKey: body.transform_key ?? null,
          defaultParams: body.default_params ?? {},
          applicableTypes,
        },
        tx,
      ),
    );
    return { rule: toRuleDto(row), isCreated: true };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Rule name already exists");
    }
    throw error;
  }
}

/** Fills and `required` have a fixed set of fitting types; others may narrow it. */
function isTypeDerived(rule: Pick<RuleRow, "action" | "type">): boolean {
  return rule.action === "fill" || rule.type === "required";
}

function assertRulePatchAllowed(existing: RuleRow, body: PatchRuleBody): void {
  if (body.transform_key !== undefined) {
    if (existing.type !== "transform") {
      throw new ValidationError("Only transform rules have a transform_key", [
        { path: "transform_key", message: "Not a transform rule" },
      ]);
    }
    assertKnownTransform(body.transform_key);
  }
  if (body.applicable_types !== undefined && isTypeDerived(existing)) {
    throw new ValidationError("applicable_types is derived for this rule", [
      { path: "applicable_types", message: "Cannot be set for this rule" },
    ]);
  }
}

function patchedApplicableTypes(
  existing: RuleRow,
  body: PatchRuleBody,
): DataTypeName[] | undefined {
  if (body.applicable_types !== undefined) return body.applicable_types;
  if (body.transform_key === undefined || !isTypeDerived(existing)) {
    return undefined;
  }
  return defaultApplicableTypes({
    action: existing.action,
    type: existing.type,
    transformKey: body.transform_key,
  });
}

export async function patchRule(
  request: Request,
  ruleId: string,
  body: PatchRuleBody,
): Promise<RuleDto> {
  const { snap } = await requireActor(request);
  const existing = await repository.findRuleById(ruleId);
  if (!existing) throw new NotFoundError("Rule not found");
  const catalogIds = await repository.listDistinctCatalogIdsForRule(ruleId);
  assertCanMutateRule(snap, catalogIds);
  const expectedRowVersion = requireIfMatch(request);

  assertRulePatchAllowed(existing, body);
  const applicableTypes = patchedApplicableTypes(existing, body);

  try {
    const row = await withManageUow((tx) =>
      repository.updateRule(
        {
          id: ruleId,
          expectedRowVersion,
          name: body.name,
          description: body.description,
          transformKey: body.transform_key,
          defaultParams: body.default_params,
          applicableTypes,
        },
        tx,
      ),
    );
    if (!row) throwStaleWrite();
    return toRuleDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Rule name already exists");
    }
    throw error;
  }
}

export async function deleteRule(
  request: Request,
  ruleId: string,
): Promise<void> {
  const { snap } = await requireActor(request);
  const existing = await repository.findRuleById(ruleId);
  if (!existing) throw new NotFoundError("Rule not found");
  const catalogIds = await repository.listDistinctCatalogIdsForRule(ruleId);
  assertCanMutateRule(snap, catalogIds);
  if ((await repository.countLinksForRule(ruleId)) > 0) {
    throw new ConflictError("Rule is linked to table fields");
  }
  const hasDeleted = await withManageUow((tx) =>
    repository.deleteRule(ruleId, tx),
  );
  if (!hasDeleted) throw new NotFoundError("Rule not found");
}

export async function copyRule(
  request: Request,
  ruleId: string,
): Promise<RuleDto> {
  const { snap } = await requireActor(request);
  const existing = await repository.findRuleById(ruleId);
  if (!existing) throw new NotFoundError("Rule not found");
  assertCanCreateRule(snap);
  // The shared required rule is unique by type: there is nothing to copy.
  if (existing.type === "required") {
    throw new ConflictError("The required rule cannot be copied");
  }
  const baseName = existing.name.replace(/\s+\(copy\)(\s+\(copy\))*$/i, "");
  try {
    const row = await withManageUow((tx) =>
      repository.insertRule(
        {
          id: createSystemId("RUL"),
          name: `${baseName} (copy)`,
          description: existing.description,
          action: existing.action,
          type: existing.type,
          transformKey: existing.transform_key,
          defaultParams: { ...existing.default_params },
          applicableTypes: [...existing.applicable_types],
        },
        tx,
      ),
    );
    return toRuleDto(row);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("Rule name already exists");
    }
    throw error;
  }
}
