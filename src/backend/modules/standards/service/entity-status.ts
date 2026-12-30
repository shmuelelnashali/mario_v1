import "server-only";

import { optionsFor, type TableTree } from "./hierarchy";

/**
 * How far a work row is on its way to the team lead's approval. Stored in the
 * system column `entity_status`; only a `ready` row may be sent.
 */
export type EntityStatus = "untagged" | "tagged" | "ready";

type FieldValues = Readonly<Record<string, string | null>>;

function isFilled(values: FieldValues, fieldKey: string): boolean {
  return (values[fieldKey] ?? "").trim() !== "";
}

/** Fields that have a parent or a child in the table's hierarchy. */
function hierarchyKeys(tree: TableTree): Set<string> {
  const known = new Set(tree.fields.map((field) => field.fieldKey));
  return new Set(
    tree.fields.flatMap(({ fieldKey, parentFieldKey }) =>
      parentFieldKey && known.has(parentFieldKey)
        ? [fieldKey, parentFieldKey]
        : [],
    ),
  );
}

/**
 * The chosen parent has no values below it, so the level stays empty: an
 * empty level there is not missing (nor fails "required").
 */
export function isDeadEnd(
  tree: TableTree,
  fieldKey: string,
  values: FieldValues,
): boolean {
  const parentKey = tree.fields.find(
    (field) => field.fieldKey === fieldKey,
  )?.parentFieldKey;
  if (!parentKey) return false;
  const parentCode = values[parentKey] ?? "";
  if (parentCode === "") return isDeadEnd(tree, parentKey, values);
  return optionsFor(tree.edges, fieldKey, parentCode).length === 0;
}

/** A failed check, as far as the status reads it. */
type IssueSeverity = { severity: "error" | "warning" };

/**
 * Status of one row from its target table, values and validation results.
 * Pure. The validation is the one source of what a row still needs: a field
 * is required because it has a "required" check (every new field gets one),
 * and an error of any check keeps the row from being sent; a warning does not.
 * - untagged: no target table; or errors, and a hierarchy level is empty
 * - tagged: errors, with the hierarchy filled to the end
 * - ready: assigned, and no check failed as an error
 * Issues null means the row was never checked: not ready.
 */
export function entityStatus(input: {
  tree: TableTree | undefined;
  values: FieldValues;
  issues: readonly IssueSeverity[] | null;
}): EntityStatus {
  const { tree, values, issues } = input;
  if (!tree) return "untagged";
  if (issues && !issues.some((issue) => issue.severity === "error")) {
    return "ready";
  }
  const hierarchy = hierarchyKeys(tree);
  const isLevelMissing = (key: string) =>
    key in values && !isFilled(values, key) && !isDeadEnd(tree, key, values);
  return [...hierarchy].some(isLevelMissing) ? "untagged" : "tagged";
}
