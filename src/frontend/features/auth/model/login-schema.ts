import { zLoginBody } from "@/shared/api/generated/zod.gen";

/** Login form schema — generated OpenAPI Zod, no hand-rolled DTO. */
export const loginFormSchema = zLoginBody;

export type LoginFormValues = {
  email: string;
  password: string;
};
