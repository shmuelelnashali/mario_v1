/**
 * HTTP/API Zod DTOs for catalogs — source for OpenAPI generation.
 * No `server-only`: imported by `pnpm openapi:gen`.
 */

import { z } from "zod";

const conditionOpSchema = z.enum([
  "equals",
  "not_equals",
  "contains",
  "not_contains",
  "one_of",
  "not_one_of",
  "is_empty",
  "not_empty",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
]);

/** Ops that order values: numbers, or dates (`YYYY-MM-DD`, optional time). */
export const ORDER_OPS = ["gt", "gte", "lt", "lte", "between"] as const;

export type Comparable = { kind: "number" | "date"; at: number };

const NUMBER_TEXT = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
/** A date, maybe a time (00:00–23:59), and a zone only after a time. */
const DATE_TEXT =
  /^\d{4}-\d{2}-\d{2}(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:?\d{2})?)?$/;

/** The YYYY-MM-DD part names a real day (Date.parse turns 02-30 into 03-01). */
function isCalendarDay(text: string): boolean {
  const [year = 0, month = 0, day = 0] = text
    .slice(0, 10)
    .split("-")
    .map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * A value as an order compares it: a number, or a date (a time with no zone
 * is UTC). Anything else is null — an order condition never matches it.
 */
export function comparableOf(
  raw: string | null | undefined,
): Comparable | null {
  const text = (raw ?? "").trim();
  if (NUMBER_TEXT.test(text)) return { kind: "number", at: Number(text) };
  if (!DATE_TEXT.test(text) || !isCalendarDay(text)) return null;
  const iso = text.replace(" ", "T");
  // A date alone already parses as UTC; a time without a zone would not.
  const isLocalTime =
    iso.includes("T") && !/(?:[Zz]|[+-]\d{2}:?\d{2})$/.test(iso);
  const at = Date.parse(isLocalTime ? `${iso}Z` : iso);
  return Number.isFinite(at) ? { kind: "date", at } : null;
}

/** `between`'s value: "min|max", both of one kind, min not after max. */
export function betweenOf(
  raw: string | undefined,
): { min: Comparable; max: Comparable } | null {
  const parts = (raw ?? "").split("|");
  if (parts.length !== 2) return null;
  const min = comparableOf(parts[0]);
  const max = comparableOf(parts[1]);
  if (!min || !max || min.kind !== max.kind || min.at > max.at) return null;
  return { min, max };
}

/** ConditionsV1 atom — shared DSL for rule-link conditions (`on` = field_key / raw:…). */
const conditionAtomSchema = z
  .object({
    on: z.string().min(1).max(100),
    op: conditionOpSchema,
    value: z
      .string()
      .max(2000)
      .optional()
      .describe(
        "gt/gte/lt/lte: a number or a date (YYYY-MM-DD, optional time). between: 'min|max', both of one kind, min not after max; bounds included. one_of: values split by '|'.",
      ),
    grp: z.number().int().optional(),
  })
  .superRefine((atom, ctx) => {
    if (atom.op === "between" && !betweenOf(atom.value)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message:
          "between needs 'min|max': two numbers or two dates, min not after max",
      });
    } else if (
      atom.op !== "between" &&
      (ORDER_OPS as readonly string[]).includes(atom.op) &&
      !comparableOf(atom.value)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Needs a number or a date (YYYY-MM-DD)",
      });
    }
  });

export const conditionsV1Schema = z.array(conditionAtomSchema).max(100);

/** English technical key — same rule as field keys. */
const technicalKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,62}$/, "Invalid key");

/** English display name shown next to the Hebrew `display_name`. */
const aliasSchema = z.string().min(1).max(200);

/** SDE owner account of a table; stored as plain text for now. */
const sdeOwnerSchema = z.string().max(200);
const sdePasswordSchema = z.string().max(200);

const teamRefSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const catalogSchema = z.object({
  id: z.string(),
  key: technicalKeySchema,
  alias: aliasSchema,
  display_name: z.string().min(1).max(200),
  description: z.string().nullable(),
  is_active: z.boolean(),
  teams: z.array(teamRefSchema),
  table_count: z.number().int(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  row_version: z.number().int(),
});

export const catalogListResponseSchema = z.object({
  items: z.array(catalogSchema),
});

export const createCatalogBodySchema = z.object({
  key: technicalKeySchema,
  alias: aliasSchema,
  display_name: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
});

export const patchCatalogBodySchema = z
  .object({
    alias: aliasSchema.optional(),
    display_name: z.string().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
  })
  .refine(
    (value) =>
      value.alias !== undefined ||
      value.display_name !== undefined ||
      value.description !== undefined,
    { message: "At least one field is required" },
  );

/** Table keys leave room for the `_id` suffix of the identity column (63-char limit). */
const tableKeySchema = technicalKeySchema.max(60);

export const catalogTableSchema = z.object({
  id: z.string(),
  catalog_id: z.string(),
  key: tableKeySchema,
  alias: aliasSchema,
  display_name: z.string().min(1).max(200),
  description: z.string().nullable(),
  sde_owner: sdeOwnerSchema,
  sde_password: sdePasswordSchema,
  is_active: z.boolean(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  row_version: z.number().int(),
});

export const catalogTableListResponseSchema = z.object({
  items: z.array(catalogTableSchema),
});

/**
 * Longest key of a new table. Its feature classes are named `<KEY>_MULTIPOINT`
 * at most, and the target database takes names of up to 30 characters.
 */
const NEW_TABLE_KEY_MAX = 30 - "_MULTIPOINT".length;

export const createCatalogTableBodySchema = z.object({
  key: tableKeySchema.max(NEW_TABLE_KEY_MAX),
  alias: aliasSchema,
  display_name: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  sde_owner: sdeOwnerSchema.optional(),
  sde_password: sdePasswordSchema.optional(),
});

export const patchCatalogTableBodySchema = z
  .object({
    alias: aliasSchema.optional(),
    display_name: z.string().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
    sde_owner: sdeOwnerSchema.optional(),
    sde_password: sdePasswordSchema.optional(),
  })
  .refine(
    (value) =>
      value.alias !== undefined ||
      value.display_name !== undefined ||
      value.description !== undefined ||
      value.sde_owner !== undefined ||
      value.sde_password !== undefined,
    { message: "At least one field is required" },
  );

export type ConditionsV1 = z.infer<typeof conditionsV1Schema>;
export type CatalogDto = z.infer<typeof catalogSchema>;
export type CreateCatalogBody = z.infer<typeof createCatalogBodySchema>;
export type PatchCatalogBody = z.infer<typeof patchCatalogBodySchema>;
export type CatalogTableDto = z.infer<typeof catalogTableSchema>;
export type CreateCatalogTableBody = z.infer<
  typeof createCatalogTableBodySchema
>;
export type PatchCatalogTableBody = z.infer<typeof patchCatalogTableBodySchema>;
