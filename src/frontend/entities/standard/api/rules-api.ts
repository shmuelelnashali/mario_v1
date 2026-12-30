import { configureApiClient } from "@/shared/api/client";
import {
  rulesCopy,
  rulesCreate,
  rulesDelete,
  rulesList,
  rulesPatch,
  type CreateRuleBody,
  type PatchRuleBody,
  type Rule,
  type RuleListResponse,
} from "@/shared/api/generated";
import { zRule, zRuleListResponse } from "@/shared/api/generated/zod.gen";
import { ifMatchHeaders, unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { CreateRuleBody, PatchRuleBody, Rule };

export async function fetchRules(): Promise<RuleListResponse> {
  configureApiClient();
  const result = await rulesList();
  return unwrapResult(
    result,
    (data) => zRuleListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

/** Creates a library rule; for the shared `required` rule the server returns the existing one. */
export async function createRule(body: CreateRuleBody): Promise<Rule> {
  configureApiClient();
  const result = await rulesCreate({ body });
  return unwrapResult(
    result,
    (data) => zRule.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function patchRule(input: {
  ruleId: string;
  body: PatchRuleBody;
  rowVersion: number;
}): Promise<Rule> {
  configureApiClient();
  const result = await rulesPatch({
    path: { ruleId: input.ruleId },
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrapResult(
    result,
    (data) => zRule.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteRule(input: { ruleId: string }): Promise<void> {
  configureApiClient();
  const result = await rulesDelete({ path: { ruleId: input.ruleId } });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}

export async function copyRule(ruleId: string): Promise<Rule> {
  configureApiClient();
  const result = await rulesCopy({ path: { ruleId } });
  return unwrapResult(
    result,
    (data) => zRule.parse(data),
    toStandardApiErrorFromResult,
  );
}
