import { identityRouter } from "@/modules/identity/router";

export async function GET(request: Request): Promise<Response> {
  return identityRouter.me(request);
}
