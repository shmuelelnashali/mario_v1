import { z } from "zod";

import { copy } from "@/shared/copy";

const valuesCopy = copy.standard.editor.values;

export const valueFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, valuesCopy.codeRequired)
    .max(200, valuesCopy.codeTooLong),
  label_he: z
    .string()
    .trim()
    .min(1, valuesCopy.labelRequired)
    .max(200, valuesCopy.labelTooLong),
});

export type ValueFormValues = z.infer<typeof valueFormSchema>;
