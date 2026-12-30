import { systemRouter } from "@/modules/system/router";

export async function GET(request: Request): Promise<Response> {
  return systemRouter.health(request);
}
