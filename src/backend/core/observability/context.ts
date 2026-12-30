import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

export type RequestContext = {
  trace_id: string;
  method: string;
  path: string;
  user_id?: string;
};

const TRACE_ID_RE = /^[\w-]{8,128}$/;

const requestStore = new AsyncLocalStorage<RequestContext>();

function resolveTraceId(request: Request): string {
  const incoming =
    request.headers.get("x-trace-id") ?? request.headers.get("x-request-id");
  if (incoming && TRACE_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

function pathOnly(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "/";
  }
}

export function createRequestContext(request: Request): RequestContext {
  return {
    trace_id: resolveTraceId(request),
    method: request.method.toUpperCase(),
    path: pathOnly(request.url),
  };
}

export function getRequestContext(): RequestContext | undefined {
  return requestStore.getStore();
}

export function getTraceId(): string | undefined {
  return requestStore.getStore()?.trace_id;
}

/** Attach authenticated user id to the current request context when present. */
export function bindRequestUser(userId: string): void {
  const ctx = requestStore.getStore();
  if (ctx) {
    ctx.user_id = userId;
  }
}

/**
 * Run work inside a request-scoped AsyncLocalStorage context.
 * Echoes `x-trace-id` on the returned Response.
 *
 * Must be called at each Route Handler / entrypoint — Next proxy does not
 * propagate ALS into handlers.
 */
export async function withRequestContext(
  request: Request,
  fn: () => Promise<Response> | Response,
): Promise<Response> {
  const ctx = createRequestContext(request);
  return requestStore.run(ctx, async () => {
    const response = await fn();
    const headers = new Headers(response.headers);
    headers.set("x-trace-id", ctx.trace_id);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });
}

/** Test / nested helper: run with an explicit context. */
export async function runWithRequestContext<T>(
  ctx: RequestContext,
  fn: () => Promise<T> | T,
): Promise<T> {
  return requestStore.run(ctx, fn);
}
