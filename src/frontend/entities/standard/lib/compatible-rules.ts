import type { FieldRule } from "../api/field-rules-api";
import type { Rule } from "../api/rules-api";
import type { TableField } from "../api/table-fields-api";

type DataType = TableField["data_type"];

/** Library rules of one action whose applicable_types include the field's data_type. */
export function compatibleRules(
  rules: readonly Rule[],
  action: Rule["action"],
  dataType: DataType,
): Rule[] {
  return rules.filter(
    (rule) =>
      rule.action === action && rule.applicable_types.includes(dataType),
  );
}

/**
 * Whether a field rule still fits the field's type. Only rule-based links can
 * stop fitting (the server checks inline sources when the type changes).
 */
export function isFieldRuleCompatible(
  link: Pick<FieldRule, "rule_id">,
  rule: Rule | undefined,
  dataType: DataType,
): boolean {
  if (!link.rule_id) {
    return true;
  }
  return rule?.applicable_types.includes(dataType) ?? false;
}
