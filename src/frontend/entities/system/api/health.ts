import { configureApiClient } from "@/shared/api/client";
import { systemHealth } from "@/shared/api/generated";
import type { HealthResponse } from "@/shared/api/generated";

export const systemHealthQueryKey = ["system", "health"] as const;

export async function fetchSystemHealth(): Promise<HealthResponse> {
  configureApiClient();
  const result = await systemHealth();
  if (result.error || !result.data) {
    throw new Error("Failed to load system health");
  }
  return result.data;
}
