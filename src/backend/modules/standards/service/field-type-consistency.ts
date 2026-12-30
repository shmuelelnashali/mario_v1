import "server-only";

import { ValidationError } from "@/core/errors";
import { listFieldRuleIssuesForFieldType } from "@/modules/rules/public";

import type { DataType } from "../schemas";
import type { TableFieldRow } from "../repository";

/**
 * Saving a new type is refused when rule links that use the field would no
 * longer fit it; every offending link is reported at once.
 * VIEW queries do not block a type change; mismatches are reported with the
 * query details.
 */
export async function assertLinksFitNewType(input: {
  catalogId: string;
  field: TableFieldRow;
  dataType: DataType;
  typeParams: Record<string, unknown>;
}): Promise<void> {
  const { catalogId, field, dataType, typeParams } = input;
  const issues = [
    ...(await listFieldRuleIssuesForFieldType({
      catalogId,
      tableFieldId: field.id,
      dataType,
      typeParams,
    })),
  ];
  if (issues.length > 0) {
    throw new ValidationError("Rule links do not fit the new type", issues);
  }
}
