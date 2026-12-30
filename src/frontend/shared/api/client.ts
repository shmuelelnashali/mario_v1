/**
 * Browser HTTP client entry — must not import from @/modules or @/core.
 * Configures the generated OpenAPI client for same-origin calls with session cookies.
 */

import { client } from "@/shared/api/generated/client.gen";

import { createSessionFetch } from "./session-fetch";

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  trace_id?: string;
};

let isConfigured = false;

export function configureApiClient(): void {
  if (isConfigured) {
    return;
  }
  client.setConfig({
    baseUrl:
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000",
    credentials: "include",
    fetch: createSessionFetch(),
  });
  isConfigured = true;
}

export function isProblem(value: unknown): value is Problem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.type === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.status === "number"
  );
}
