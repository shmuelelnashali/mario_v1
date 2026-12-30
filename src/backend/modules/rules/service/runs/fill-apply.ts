import "server-only";

import type { WorkRow } from "@/core/physical";
import { evaluateConditions } from "@/modules/catalog/public";
import { convertValue, type TableFieldRef } from "@/modules/standards/public";

import type { FieldRuleDto, RuleDto } from "../../schemas";
import {
  codeForLabel,
  isOptionField,
  isValueAllowedForRow,
  resolveHierarchyChange,
  writeHierarchyChange,
  type FillPlan,
} from "./fill-allowed";
import { resolveFillValue } from "./resolve-source";

/** What one run has decided so far for one work row. */
export type FillRowState = {
  work: WorkRow;
  /** Conditions and `field` / `raw_field` sources read this view of the row. */
  row: Record<string, string>;
  patch: Record<string, string | null>;
  notes: Record<string, unknown>;
  /** Fields already filled in this run: the first fill wins. */
  filled: Set<string>;
  /**
   * Fields the Dataset maps by hand from a raw column for the row's table
   * (for any table, while it has none): the user chose their source, so no
   * fill (a suggestion) writes them.
   */
  handMapped: ReadonlySet<string>;
  notesChanged: boolean;
};

function isEmpty(value: string | null | undefined): boolean {
  return value == null || value.trim() === "";
}

function skippedNoteKey(fieldKey: string): string {
  return `fill_skipped:${fieldKey}`;
}

function setNote(state: FillRowState, key: string, value: string): void {
  state.notes[key] = value;
  state.notesChanged = true;
}

function clearSkippedNote(state: FillRowState, fieldKey: string): void {
  const key = skippedNoteKey(fieldKey);
  if (!(key in state.notes)) return;
  delete state.notes[key];
  state.notesChanged = true;
}

/** The value as a code allowed in the row's context: itself, or the code it labels. */
function allowedCode(input: {
  state: FillRowState;
  plan: FillPlan;
  fieldKey: string;
  value: string;
}): string | null {
  const { state, plan, fieldKey, value } = input;
  const { work, row } = state;
  if (isValueAllowedForRow({ work, value, fieldKey, plan, row })) return value;
  const code = codeForLabel({ plan, work, fieldKey, value });
  return code &&
    isValueAllowedForRow({ work, value: code, fieldKey, plan, row })
    ? code
    : null;
}

/**
 * A field with a list of allowed values: the value must be allowed in this
 * row's context, as a code or as the Hebrew label of one (raw files carry
 * labels: "מגורים", not "RES").
 */
function applyOptionValue(input: {
  state: FillRowState;
  plan: FillPlan;
  fieldKey: string;
  value: string;
}): boolean {
  const { state, plan, fieldKey } = input;
  const { work, row } = state;
  const value = allowedCode(input);
  if (value === null) {
    setNote(state, skippedNoteKey(fieldKey), "value_not_allowed");
    return false;
  }
  const change = resolveHierarchyChange({ work, plan, fieldKey, value, row });
  if (!change) return false;
  writeHierarchyChange({ work, plan, change, patch: state.patch, row });
  state.filled.add(fieldKey);
  clearSkippedNote(state, fieldKey);
  return true;
}

/** A plain field: converted to the field's type once the row has a target table. */
function applyPlainValue(input: {
  state: FillRowState;
  field: TableFieldRef;
  value: string;
}): boolean {
  const { state, field } = input;
  const fieldKey = field.physical_name;
  let value = input.value;
  if (state.work.target_table_id) {
    const converted = convertValue({
      value,
      from: "text",
      to: field.data_type,
      toParams: field.type_params,
    });
    if (!converted.ok) {
      state.patch[fieldKey] = null;
      setNote(state, `convert:${fieldKey}`, converted.reason);
      state.filled.add(fieldKey);
      return true;
    }
    value = converted.value;
  }
  state.patch[fieldKey] = value;
  state.row[fieldKey] = value;
  state.work.fields[fieldKey] = value;
  state.filled.add(fieldKey);
  clearSkippedNote(state, fieldKey);
  return true;
}

/**
 * Apply one fill to one row. Returns whether the row changed. A value that is
 * not allowed for the field leaves it untouched and records a row note.
 */
export function tryApplyFill(input: {
  link: FieldRuleDto;
  rule: RuleDto | null;
  field: TableFieldRef;
  plan: FillPlan;
  state: FillRowState;
}): boolean {
  const { link, rule, field, plan, state } = input;
  const { work, row } = state;
  if (work.target_table_id && field.catalog_table_id !== work.target_table_id) {
    return false;
  }
  const fieldKey = field.physical_name;
  if (state.filled.has(fieldKey) || state.handMapped.has(fieldKey)) {
    return false;
  }
  if (link.write_mode === "only_empty" && !isEmpty(work.fields[fieldKey])) {
    return false;
  }
  const isMatched = evaluateConditions(row, link.conditions);
  const value = resolveFillValue({ link, rule, row, isMatched });
  if (value == null || value === "") return false;
  if (isOptionField(plan, work, fieldKey)) {
    return applyOptionValue({ state, plan, fieldKey, value });
  }
  return applyPlainValue({ state, field, value });
}
