import { ingestionRouter } from "@/modules/uploads/router";

export async function GET(request: Request): Promise<Response> {
  return ingestionRouter.listFileServiceSources(request);
}
