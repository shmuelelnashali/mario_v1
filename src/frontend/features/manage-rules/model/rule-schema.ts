import { z } from "zod";

import { copy } from "@/shared/copy";

export const DATA_TYPE_OPTIONS = [
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
] as const;

export const ruleFormSchema = z
  .object({
    name: z.string().trim().min(1, copy.rules.nameRequired).max(200),
    description: z.string().max(2000),
    action: z.enum(["fill", "check"]),
    type: z.enum([
      "required",
      "range",
      "regex",
      "transform",
      "length",
      "forbidden",
      "unique",
    ]),
    applicable_types: z.array(z.enum(DATA_TYPE_OPTIONS)),
    transform_key: z.string(),
    min: z.string(),
    max: z.string(),
    pattern: z.string().max(1000),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transform" && value.transform_key === "") {
      ctx.addIssue({
        code: "custom",
        path: ["transform_key"],
        message: copy.rules.transformRequired,
      });
    }
    if (hasPickableTypes(value) && value.applicable_types.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["applicable_types"],
        message: copy.rules.applicableTypesRequired,
      });
    }
  });

export type RuleFormValues = z.infer<typeof ruleFormSchema>;

/** Fills and `required` fit a fixed set of types; other checks let the author pick. */
export function hasPickableTypes(
  value: Pick<RuleFormValues, "action" | "type">,
): boolean {
  return value.action === "check" && value.type !== "required";
}
