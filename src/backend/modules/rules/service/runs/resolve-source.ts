import "server-only";

import type { FieldRuleDto, RuleDto } from "../../schemas";
import { asText } from "@/core/text";
import { runTransform } from "./transforms";

type Row = Record<string, string>;
type Params = Record<string, unknown>;

function runLibraryTransform(input: {
  rule: RuleDto | null;
  params: Params;
  row: Row;
}): string | null {
  const key = input.rule?.transform_key;
  if (!key) return null;
  const params = { ...input.rule?.default_params, ...input.params };
  const sourceField = asText(params.source_field);
  const result = runTransform({
    key,
    params,
    sourceValue: sourceField ? (input.row[sourceField] ?? "") : "",
    row: input.row,
  });
  return result.ok ? result.value : null;
}

/** Sources defined on the link itself: no library rule involved. */
const INLINE_SOURCES: Record<string, (params: Params, row: Row) => string> = {
  fixed: (params) => asText(params.value),
  list_value: (params) => asText(params.code),
  field: (params, row) => row[asText(params.field_key)] ?? "",
  raw_field: (params, row) => row[`raw:${asText(params.column)}`] ?? "",
};

/**
 * The value a fill would write for this row, or null when it has none.
 * `isMatched` is whether the link's conditions hold: only a boolean output is
 * also produced when they do not.
 */
export function resolveFillValue(input: {
  link: Pick<FieldRuleDto, "source_kind" | "params">;
  rule: RuleDto | null;
  row: Row;
  isMatched: boolean;
}): string | null {
  const { link, rule, row, isMatched } = input;
  if (link.source_kind === "bool") {
    return isMatched ? "true" : asText(link.params.otherwise) || "false";
  }
  if (!isMatched || !link.source_kind) return null;
  if (link.source_kind === "rule") {
    return runLibraryTransform({ rule, params: link.params, row });
  }
  return INLINE_SOURCES[link.source_kind]?.(link.params, row) ?? null;
}
