import "server-only";

import { ValidationError } from "@/core/errors";

const MAX_KEY_LENGTH = 255;

/**
 * `Idempotency-Key` of a request that creates a Run — required, once per user
 * action (http-openapi rule). 422 when missing or oversized.
 */
export function requireIdempotencyKey(request: Request): string {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key) {
    throw new ValidationError("Idempotency-Key header is required");
  }
  if (key.length > MAX_KEY_LENGTH) {
    throw new ValidationError(
      `Idempotency-Key must be at most ${MAX_KEY_LENGTH} characters`,
    );
  }
  return key;
}
