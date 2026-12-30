/**
 * Shared Zod pieces for the rules module — OpenAPI source. No server-only.
 */

import { z } from "zod";

/** Local copy — module schemas cannot import other modules' schemas. */
export const conditionsV1Schema = z
  .array(
    z.object({
      on: z.string().min(1).max(100),
      op: z.enum([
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
      ]),
      value: z
        .string()
        .max(2000)
        .optional()
        .describe(
          "gt/gte/lt/lte: a number or a date (YYYY-MM-DD, optional time). between: 'min|max', both of one kind, min not after max; bounds included. one_of: values split by '|'. An order condition never matches a row value of another kind.",
        ),
      grp: z.number().int().optional(),
    }),
  )
  .max(100);

export const dataTypeSchema = z.enum([
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
]);

/** `fill` writes a value into a work row; `check` validates one. */
export const ruleActionSchema = z.enum(["fill", "check"]);

export const jsonObjectSchema = z.record(z.string(), z.unknown());

export const timestampSchema = z.string().datetime();

export type RuleAction = z.infer<typeof ruleActionSchema>;
export type DataTypeName = z.infer<typeof dataTypeSchema>;
