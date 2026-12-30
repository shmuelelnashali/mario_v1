import { configureApiClient } from "@/shared/api/client";
import { authMe, type MeResponse } from "@/shared/api/generated";
import { zMeResponse } from "@/shared/api/generated/zod.gen";

export type { MeResponse };

export async function fetchMe(): Promise<MeResponse> {
  configureApiClient();
  const result = await authMe();
  if (result.error || !result.data) {
    throw new Error("Failed to load current user");
  }
  return zMeResponse.parse(result.data);
}
