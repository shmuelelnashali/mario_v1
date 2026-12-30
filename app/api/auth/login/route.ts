import { identityRouter } from "@/modules/identity/router";

export async function POST(request: Request): Promise<Response> {
  return identityRouter.login(request);
}
