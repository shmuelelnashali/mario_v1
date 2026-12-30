import { identityRouter } from "@/modules/identity/router";

export async function GET(request: Request): Promise<Response> {
  return identityRouter.listUsers(request);
}

export async function POST(request: Request): Promise<Response> {
  return identityRouter.createUser(request);
}
