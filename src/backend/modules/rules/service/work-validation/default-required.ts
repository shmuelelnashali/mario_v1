/**
 * Every field a table gets starts out required: a `check` field rule on the
 * library's shared "required" rule, as an error, in the same transaction.
 * The validation is the one source of what a row needs before it is sent;
 * removing the field rule is how a field becomes optional.
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import { logger } from "@/core/observability/logger";
import { createSystemId } from "@/core/ids";

import * as repository from "../../repository";
import type { ManageClient } from "../../repository";

export async function linkDefaultRequired(
  input: { catalogId: string; tableFieldId: string },
  client?: ManageClient,
): Promise<void> {
  const rule = await repository.findRuleByType("required", client);
  if (!rule) {
    logger.warn(
      { catalogId: input.catalogId, tableFieldId: input.tableFieldId },
      "No required rule in the library; the new field starts optional",
    );
    return;
  }
  await repository.insertFieldRule(
    {
      id: createSystemId("FRL"),
      catalogId: input.catalogId,
      tableFieldId: input.tableFieldId,
      action: "check",
      ruleId: rule.id,
      sourceKind: null,
      params: {},
      conditions: [],
      rank: 0,
      writeMode: null,
      severity: "error",
      isActive: true,
    },
    client,
  );
}
