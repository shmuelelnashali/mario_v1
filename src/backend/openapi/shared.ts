import { z } from "zod";

/** Shared Problem Details (RFC 9457) body for error responses. */
export const problemDetailsSchema = z
  .object({
    type: z.string().url(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    trace_id: z.string().optional(),
  })
  .passthrough();

export const okResponseSchema = z.object({
  ok: z.literal(true),
});
