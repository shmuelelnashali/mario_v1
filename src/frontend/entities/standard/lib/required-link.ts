import type { FieldRule } from "../api/field-rules-api";
import type { Rule } from "../api/rules-api";

export type RequiredLinkState = {
  link: FieldRule;
  rule: Rule;
} | null;

/** Find the check link of the shared `required` rule for a table field, if any. */
export function findRequiredLink(input: {
  links: readonly FieldRule[];
  rules: readonly Rule[];
  tableFieldId: string;
}): RequiredLinkState {
  for (const link of input.links) {
    if (link.table_field_id !== input.tableFieldId || link.action !== "check") {
      continue;
    }
    const rule = input.rules.find(
      (item) => item.id === link.rule_id && item.type === "required",
    );
    if (rule) {
      return { link, rule };
    }
  }
  return null;
}

/** The shared `required` rule of the library (there is at most one). */
export function findRequiredRule(rules: readonly Rule[]): Rule | undefined {
  return rules.find((rule) => rule.type === "required");
}
