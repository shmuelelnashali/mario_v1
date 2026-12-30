import { z } from "zod";

import { copy } from "@/shared/copy";

export const rejectFieldFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, copy.standard.library.reject.reasonRequired)
    .max(2000, copy.standard.library.form.descriptionTooLong),
});

export type RejectFieldFormValues = z.infer<typeof rejectFieldFormSchema>;
