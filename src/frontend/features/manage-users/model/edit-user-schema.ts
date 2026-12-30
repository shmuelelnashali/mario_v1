import { z } from "zod";

import { copy } from "@/shared/copy";
import type { PatchUserBody } from "@/shared/api/generated";

const createCopy = copy.adminUsers.create;

export const editUserFormSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, createCopy.displayNameRequired)
    .max(200),
  disabled: z.boolean(),
  password: z
    .string()
    .refine(
      (value) => value.trim() === "" || value.length >= 8,
      createCopy.passwordRequired,
    ),
  is_super_admin: z.boolean(),
});

export type EditUserFormValues = z.infer<typeof editUserFormSchema>;

export function toPatchUserBody(
  values: EditUserFormValues,
  input: {
    allowSensitive: boolean;
    original: {
      display_name: string;
      disabled: boolean;
      is_super_admin: boolean;
    };
  },
): PatchUserBody {
  const body: PatchUserBody = {};
  if (values.display_name !== input.original.display_name) {
    body.display_name = values.display_name;
  }
  if (input.allowSensitive && values.disabled !== input.original.disabled) {
    body.disabled = values.disabled;
  }
  if (
    input.allowSensitive &&
    values.is_super_admin !== input.original.is_super_admin
  ) {
    body.is_super_admin = values.is_super_admin;
  }
  if (input.allowSensitive && values.password.trim().length > 0) {
    body.password = values.password;
  }
  return body;
}
