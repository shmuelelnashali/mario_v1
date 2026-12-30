/**
 * Field parent-cycle guard for tree edits.
 */

import "server-only";

import { ValidationError } from "@/core/errors";

/** DFS: proposed parent must not be self or a descendant of fieldId. */
export function assertNoFieldCycle(
  fields: readonly { id: string; parentFieldId: string | null }[],
  fieldId: string,
  proposedParentId: string | null,
): void {
  if (!proposedParentId) return;
  if (proposedParentId === fieldId) {
    throw new ValidationError("Field cannot be its own parent", [
      { path: "parent_field_id", message: "Cycle" },
    ]);
  }
  const byId = new Map(fields.map((f) => [f.id, f]));
  const seen = new Set<string>();
  let cur: string | null = proposedParentId;
  while (cur) {
    if (cur === fieldId) {
      throw new ValidationError("Parent field would create a cycle", [
        { path: "parent_field_id", message: "Cycle" },
      ]);
    }
    if (seen.has(cur)) {
      throw new ValidationError("Existing field parent cycle detected", [
        { path: "parent_field_id", message: "Cycle" },
      ]);
    }
    seen.add(cur);
    cur = byId.get(cur)?.parentFieldId ?? null;
  }
}
