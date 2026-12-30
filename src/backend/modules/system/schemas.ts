/**
 * HTTP/API Zod DTOs for system — source for OpenAPI generation.
 * No `server-only`: imported by `pnpm openapi:gen`.
 */

import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  checked_at: z.string().datetime(),
});

export const readyResponseSchema = z.object({
  ready: z.boolean(),
  checked_at: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ReadyResponse = z.infer<typeof readyResponseSchema>;
