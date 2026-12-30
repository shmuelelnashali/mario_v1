import { configureApiClient } from "@/shared/api";
import { authLogin, authLogout } from "@/shared/api/generated/sdk.gen";
import type { LoginBody } from "@/shared/api/generated/types.gen";

configureApiClient();

export async function loginWithPassword(body: LoginBody) {
  return authLogin({ body });
}

export async function logoutCurrentSession() {
  return authLogout();
}
