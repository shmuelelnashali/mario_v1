import { z } from "zod";

import { areaIdSchema } from "./areas";

/** Largest page a client may request in one call. */
const MAX_PAGE_ROWS = 1_000;

const commonOperations = ["empty", "blank", "notBlank"] as const;

export const textConditionSchema = z.object({
  filterType: z.literal("text"),
  type: z
    .enum([
      ...commonOperations,
      "equals",
      "notEqual",
      "contains",
      "notContains",
      "startsWith",
      "endsWith",
    ])
    .nullish(),
  filter: z.string().max(500).nullish(),
});

export const numberConditionSchema = z.object({
  filterType: z.literal("number"),
  type: z
    .enum([
      ...commonOperations,
      "equals",
      "notEqual",
      "lessThan",
      "lessThanOrEqual",
      "greaterThan",
      "greaterThanOrEqual",
      "inRange",
    ])
    .nullish(),
  filter: z.number().nullish(),
  filterTo: z.number().nullish(),
});

const conditionSchema = z.discriminatedUnion("filterType", [
  textConditionSchema,
  numberConditionSchema,
]);

export const combinedConditionSchema = z.object({
  filterType: z.enum(["text", "number"]),
  operator: z.enum(["AND", "OR"]),
  conditions: z.array(conditionSchema).min(1).max(2),
});

export const columnFilterSchema = z.union([
  combinedConditionSchema,
  conditionSchema,
]);

const filterModelSchema = z.record(z.string(), columnFilterSchema).default({});

/** The area drawn on the map, part of the filter on screen; null for none. */
const areaFilterSchema = areaIdSchema.nullish();

/**
 * A page of the working view. Keyset first: `after` is the mario_id of the
 * row just before start_row, and the page is read from the index after it
 * (constant cost at any depth). Without it, a page past the first has its
 * cursor found server-side by an id-only OFFSET — cheaper than reading whole
 * rows at OFFSET, but still growing with depth. The total is a count of the
 * whole filtered view, so it is computed only when asked for.
 */
export const rowsQueryBodySchema = z
  .object({
    start_row: z.number().int().min(0),
    end_row: z.number().int().min(1),
    filter_model: filterModelSchema,
    area_id: areaFilterSchema,
    after: z.string().max(60).nullish(),
    include_total: z.boolean().default(false),
  })
  .refine((body) => body.end_row > body.start_row, {
    message: "end_row must be greater than start_row",
    path: ["end_row"],
  })
  .refine((body) => body.end_row - body.start_row <= MAX_PAGE_ROWS, {
    message: `A page may hold at most ${MAX_PAGE_ROWS} rows`,
    path: ["end_row"],
  });

/**
 * "Select all" pressed under the grids' filter: `add` ticks every row the
 * filter matches, `sub` unticks that filter's share. The filter is stored as
 * it is — a rule, never the ids it expands to.
 */
export const selectionRoundBodySchema = z.object({
  op: z.enum(["add", "sub"]),
  filter_model: filterModelSchema,
  area_id: areaFilterSchema,
});

/** One row's checkbox: tick (`add`) or untick (`sub`) a single work row. */
export const selectionRowBodySchema = z.object({
  op: z.enum(["add", "sub"]),
  row_id: z.string().min(1).max(40),
});

/** The filter on screen, which the header's three states are read against. */
export const selectionSummaryBodySchema = z.object({
  filter_model: filterModelSchema,
  area_id: areaFilterSchema,
});

/**
 * Where one row sits in the grids' order under their filter. mario_id is a
 * uuid in every Dataset's staging tables; checking it here turns a malformed
 * id into a 422 instead of a Postgres cast error.
 */
export const locateRowBodySchema = z.object({
  mario_id: z.uuid(),
  filter_model: filterModelSchema,
  area_id: areaFilterSchema,
  /** Size of the block the client loads pages in; picks which cursor to return. */
  page_size: z.number().int().min(1).max(MAX_PAGE_ROWS),
});

/**
 * The per-row "is it selected" field. Prefixed like mario_id so it cannot
 * collide with a source column a file happens to call `selected`.
 */
export const MARIO_SELECTED = "mario_selected";

/** The per-row keyset cursor: what `after` takes to continue below this row. */
export const MARIO_CURSOR = "mario_cursor";

/**
 * One row of a Dataset's raw or work table. Columns follow the Dataset (source
 * columns / standard fields), so beyond the system fields the shape is open.
 */
export const datasetRowSchema = z
  .object({
    row_id: z.string(),
    mario_id: z.string(),
    mario_cursor: z.string(),
    mario_selected: z
      .boolean()
      .describe("Whether the caller's selection covers this row."),
  })
  .catchall(z.unknown());

/**
 * How a standard field is edited in the enrichment grid. A field that several
 * target tables share is merged: a value list in any of them makes it a list,
 * and their labels combine.
 */
export type GridColumnEditDto = {
  /** "raw_column": filled from a raw column picked in processing. */
  fill_mode: "manual" | "options" | "raw_column";
  data_type: string;
  /** Grid column id of the field above it in the hierarchy; null for a root. */
  parent_id: string | null;
  /** code → Hebrew label, for showing codes and for the dropdown. */
  labels: Record<string, string>;
  /** The target tables that fill the column from a raw column, by name. */
  raw_tables: { id: string; name: string }[];
  /** The target tables that have this field; a row of another has no use for it. */
  table_ids: string[];
};

/** A column the grid shows; `kind` picks its filter (text or number). */
export type GridColumnDto = {
  /** The row field the column shows. */
  id: string;
  /** The id filters use; differs when both tables have a column of this name. */
  filter_id: string;
  kind: "text" | "number";
  /** Set on the enrichment side for standard fields; null when not editable. */
  edit: GridColumnEditDto | null;
  /**
   * Names to show in place of stored ids, by id: the target table column
   * shows each table's Hebrew name. Null when the column shows its values.
   */
  value_labels: Record<string, string> | null;
};

export type DatasetGridColumnsDto = {
  raw: GridColumnDto[];
  enrichment: GridColumnDto[];
};

/** last_row: total matching the filter; null unless include_total was set. */
export const datasetRowsPageSchema = z.object({
  rows: z.array(datasetRowSchema),
  last_row: z.number().int().min(0).nullable(),
});

/**
 * The selection's state: `rev` (after a write, rows read before it are
 * stale) and `map_key`, which the map's tile URLs carry so each feature
 * comes marked as selected or not. Null when nothing is selected.
 */
export const selectionStateSchema = z.object({
  rev: z.number().int().min(0),
  map_key: z
    .string()
    .nullable()
    .describe(
      "Names the selection in tile URLs; null when nothing is selected.",
    ),
});

/** All selected rows, the selected ones matching the filter, all matching it. */
export const selectionSummarySchema = z.object({
  selected: z.number().int().min(0),
  selected_matching: z.number().int().min(0),
  matching: z.number().int().min(0),
});

/**
 * Zero-based position in the filtered order (null when the filter hides the
 * record), the keyset cursor that opens the page of `page_size` holding it
 * (null for the first page), and the row itself.
 */
export const rowLocationSchema = z.object({
  row_index: z.number().int().min(0).nullable(),
  page_cursor: z.string().nullable(),
  row_id: z.string().nullable(),
});

export type DatasetRow = z.infer<typeof datasetRowSchema>;
export type RowsPage<TRow> = { rows: TRow[]; last_row: number | null };
export type RowsQueryBody = z.infer<typeof rowsQueryBodySchema>;
export type SelectionRoundBody = z.infer<typeof selectionRoundBodySchema>;
export type SelectionRowBody = z.infer<typeof selectionRowBodySchema>;
export type SelectionSummaryBody = z.infer<typeof selectionSummaryBodySchema>;
export type LocateRowBody = z.infer<typeof locateRowBodySchema>;
export type SelectionState = z.infer<typeof selectionStateSchema>;
export type SelectionSummary = z.infer<typeof selectionSummarySchema>;
export type RowLocation = z.infer<typeof rowLocationSchema>;
