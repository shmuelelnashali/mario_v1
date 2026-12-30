/**
 * The Hebrew message of a failed validation check, built from the issue the
 * server stores (so rewording a message needs no re-check of the rows).
 * Docs (Hebrew): docs/validation.md
 */
import { copy } from "@/shared/copy";

import type { ValidationIssue } from "../model/validation";

const text = copy.processing.validation;

const NONE_VALUES = new Set(["none", "null", "n/a"]);

const SEVERITY_MARK: Record<ValidationIssue["severity"], string> = {
  error: "✗",
  warning: "⚠",
};

function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, value),
    template,
  );
}

function detailTemplate(issue: ValidationIssue): string {
  if (issue.reason === "empty") {
    return issue.value && NONE_VALUES.has(issue.value.toLowerCase())
      ? text.details.emptyNone
      : text.details.empty;
  }
  if (issue.reason === "route_mismatch" && issue.value) {
    return text.details.route_mismatch_named;
  }
  return text.details[issue.reason];
}

/** The limit as the message names it: a data type in Hebrew. */
function limitText(issue: ValidationIssue): string {
  if (issue.limit === undefined) return "";
  const limit = String(issue.limit);
  if (issue.reason !== "bad_type") return limit;
  const dataTypes: Record<string, string> = copy.standard.editor.dataTypes;
  return dataTypes[limit] ?? limit;
}

/** "«קומות» הוא 55, והמקסימום הוא 40" — or the link's own message. */
export function issueDetail(issue: ValidationIssue, fieldLabel: string) {
  if (issue.message) return issue.message;
  const value = issue.value ?? "";
  return fill(detailTemplate(issue), {
    field: fieldLabel,
    value,
    limit: limitText(issue),
    length: String([...value].length),
    count: String(issue.count ?? ""),
  });
}

/** "✗ ערך גדול מדי – «קומות» הוא 55, והמקסימום הוא 40" */
export function issueMessage(
  issue: ValidationIssue,
  fieldLabel: string,
): string {
  return `${SEVERITY_MARK[issue.severity]} ${text.titles[issue.reason]} – ${issueDetail(issue, fieldLabel)}`;
}
