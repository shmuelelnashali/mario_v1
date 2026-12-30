import "server-only";

import type { z, ZodError } from "zod";

import { ValidationError } from "../errors";

function toValidationError(error: ZodError): ValidationError {
  const fieldErrors = error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "(root)",
    message: issue.message,
  }));
  return new ValidationError("Validation failed", fieldErrors);
}

export function parseWithSchema<T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw toValidationError(result.error);
  }
  return result.data;
}

export async function parseJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ValidationError("Content-Type must be application/json");
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }

  return parseWithSchema(schema, raw);
}
