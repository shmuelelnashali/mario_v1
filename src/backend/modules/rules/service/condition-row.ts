/**
 * The row conditions read, for every engine that evaluates them — fills,
 * table routes and the validation — so a condition means the same in all.
 * Work fields by key, raw columns as `raw:<source name>`, every value as
 * text ("" when empty), and `target_table_id` last, so no field shadows it.
 * Pure.
 */
import "server-only";

type Values = Readonly<Record<string, string | null | undefined>>;

export function conditionRow(input: {
  fields: Values;
  /** Raw columns by source name; none when the engine read none. */
  raw?: Values;
  targetTableId: string | null | undefined;
}): Record<string, string> {
  const row: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.fields)) {
    row[key] = value ?? "";
  }
  for (const [key, value] of Object.entries(input.raw ?? {})) {
    row[`raw:${key}`] = value ?? "";
  }
  row.target_table_id = input.targetTableId ?? "";
  return row;
}
