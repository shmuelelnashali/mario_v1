import { configureApiClient } from "@/shared/api/client";
import {
  fieldRulesCreate,
  fieldRulesDelete,
  fieldRulesList,
  fieldRulesPatch,
  type CreateFieldRuleBody,
  type FieldRule,
  type FieldRuleListResponse,
  type PatchFieldRuleBody,
} from "@/shared/api/generated";
import {
  zFieldRule,
  zFieldRuleListResponse,
} from "@/shared/api/generated/zod.gen";
import { ifMatchHeaders, unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { CreateFieldRuleBody, FieldRule, PatchFieldRuleBody };

type CatalogScope = { catalogId: string };

export async function fetchFieldRules(
  scope: CatalogScope,
): Promise<FieldRuleListResponse> {
  configureApiClient();
  const result = await fieldRulesList({ path: scope });
  return unwrapResult(
    result,
    (data) => zFieldRuleListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function createFieldRule(
  scope: CatalogScope & { body: CreateFieldRuleBody },
): Promise<FieldRule> {
  configureApiClient();
  const result = await fieldRulesCreate({
    path: { catalogId: scope.catalogId },
    body: scope.body,
  });
  return unwrapResult(
    result,
    (data) => zFieldRule.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function patchFieldRule(
  scope: CatalogScope & {
    id: string;
    body: PatchFieldRuleBody;
    rowVersion: number;
  },
): Promise<FieldRule> {
  configureApiClient();
  const result = await fieldRulesPatch({
    path: { catalogId: scope.catalogId, id: scope.id },
    body: scope.body,
    headers: ifMatchHeaders(scope.rowVersion),
  });
  return unwrapResult(
    result,
    (data) => zFieldRule.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteFieldRule(
  scope: CatalogScope & { id: string },
): Promise<void> {
  configureApiClient();
  const result = await fieldRulesDelete({
    path: { catalogId: scope.catalogId, id: scope.id },
  });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}
