/** Row actions on a Dataset's work table — OpenAPI source. No server-only. */

import { z } from "zod";

import { validationIssueSchema } from "./validation";

export const rowSelectionBodySchema = z.object({
  row_ids: z.array(z.string().min(1)).min(1).max(500),
});

export const setTargetTableBodySchema = rowSelectionBodySchema.extend({
  target_table_id: z.string().min(1).nullable(),
});

export const duplicateLineEndBodySchema = rowSelectionBodySchema.extend({
  wkt_field_key: z.string().min(1).max(128),
});

export const patchCellBodySchema = z.object({
  value: z.string().max(8000).nullable(),
});

/**
 * One value written into a column of every row the caller has selected.
 * `expected_selected` is the count the user confirmed: a selection of any
 * other size by now is a 409, never a silent edit of rows they did not see.
 */
export const selectionCellsBodySchema = z.object({
  field_key: z.string().min(1).max(128),
  value: z.string().max(8000).nullable(),
  expected_selected: z.number().int().min(1),
});

/** Send the caller's selection to approval; the count works as above. */
export const sendSelectionBodySchema = z.object({
  expected_selected: z.number().int().min(1),
});

/** Send rows back to the editor; the note says what to fix. */
export const returnRowsBodySchema = rowSelectionBodySchema.extend({
  note: z.string().trim().min(1).max(1000),
});

export const patchCellResponseSchema = z.object({
  row_id: z.string(),
  field_key: z.string(),
  value: z.string().nullable(),
  row_version: z.number().int(),
  validation_issues: z
    .array(validationIssueSchema)
    .nullable()
    .describe("The row's failed checks after the edit; null when unassigned."),
});

export const rowActionResultSchema = z.object({
  changed: z.number().int(),
  skipped: z.number().int(),
  created: z.number().int().optional(),
  details: z.record(z.string(), z.number().int()).optional(),
  commit_id: z
    .string()
    .optional()
    .describe("The Commit that publishes the approved rows; approval only."),
});

/** Named query params of `GET …/options`; `parent.<field_key>` params are open-ended. */
export const datasetOptionsQuerySchema = z.object({
  field_key: z.string().min(1),
  target_table_id: z.string().min(1).optional(),
});

export const datasetOptionsResponseSchema = z.object({
  items: z.array(
    z.object({
      code: z.string(),
      present_in_table_ids: z.array(z.string()),
    }),
  ),
});

export type SetTargetTableBody = z.infer<typeof setTargetTableBodySchema>;
export type RowSelectionBody = z.infer<typeof rowSelectionBodySchema>;
export type DuplicateLineEndBody = z.infer<typeof duplicateLineEndBodySchema>;
export type PatchCellBody = z.infer<typeof patchCellBodySchema>;
export type PatchCellResponse = z.infer<typeof patchCellResponseSchema>;
export type SelectionCellsBody = z.infer<typeof selectionCellsBodySchema>;
export type SendSelectionBody = z.infer<typeof sendSelectionBodySchema>;
export type ReturnRowsBody = z.infer<typeof returnRowsBodySchema>;
export type RowActionResult = z.infer<typeof rowActionResultSchema>;

/** Rows of one target table that wait for approval (RSC only, no route). */
export type PendingApprovalTable = {
  table_id: string;
  table_name: string;
  /** The table's columns; every row's `values` follow this order. */
  columns: string[];
  rows: {
    row_id: string;
    sent_by: string;
    sent_at: string;
    /** Shown as they are: list codes are already replaced by their labels. */
    values: string[];
  }[];
};

export type PendingApprovalDataset = {
  dataset_id: string;
  dataset_name: string;
  catalog_name: string;
  /** All the waiting rows; `tables` holds the first of them. */
  total: number;
  tables: PendingApprovalTable[];
};

/** What a user may do with a Dataset's rows (RSC only, no route). */
export type RowPermissions = {
  /** Edit drafts, send them, and take them back. */
  canEdit: boolean;
  /** Team lead: edit sent rows, approve or return them, undo an approval. */
  canApprove: boolean;
};
