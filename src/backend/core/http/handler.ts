import "server-only";

import { withRequestContext } from "../observability/context";
import { toProblemResponse } from "./map-error";

export function jsonResponse(data: unknown, init?: ResponseInit): Response {
  return Response.json(data, {
    ...init,
    status: init?.status ?? 200,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

/**
 * Route Handler wrapper: request ALS context + DomainError/Zod → Problem Details.
 */
export async function routeHandler(
  request: Request,
  handler: () => Promise<Response> | Response,
): Promise<Response> {
  return withRequestContext(request, async () => {
    try {
      return await handler();
    } catch (error) {
      return toProblemResponse(error);
    }
  });
}
