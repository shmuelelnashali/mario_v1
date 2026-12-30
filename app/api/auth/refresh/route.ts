import { identityRouter } from "@/modules/identity/router";

export async function POST(request: Request): Promise<Response> {
  return identityRouter.refresh(request);
}
