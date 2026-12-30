import type { TableField } from "@/entities/standard";

export type ReorderStep = {
  fieldId: string;
  rowVersion: number;
  sortOrder: number;
};

export type MoveDirection = "up" | "down";

/** The table's movable fields in display order (the identity field always stays first). */
export function movableFields(
  fields: readonly TableField[],
  catalogTableId: string,
): TableField[] {
  return fields
    .filter(
      (field) => field.catalog_table_id === catalogTableId && !field.is_id,
    )
    .sort((left, right) => left.sort_order - right.sort_order);
}

/**
 * Patches that move one field a step. The order is renumbered 1..n, and only fields whose
 * `sort_order` actually changes are patched (usually the two swapped ones). Returns an empty
 * plan at either end of the list.
 */
export function planMove(input: {
  ordered: readonly TableField[];
  fieldId: string;
  direction: MoveDirection;
}): ReorderStep[] {
  const { ordered, fieldId, direction } = input;
  const from = ordered.findIndex((field) => field.id === fieldId);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ordered.length) {
    return [];
  }
  const next = [...ordered];
  const [moved] = next.splice(from, 1);
  if (!moved) {
    return [];
  }
  next.splice(to, 0, moved);
  return next.flatMap((field, index) =>
    field.sort_order === index + 1
      ? []
      : [
          {
            fieldId: field.id,
            rowVersion: field.row_version,
            sortOrder: index + 1,
          },
        ],
  );
}
