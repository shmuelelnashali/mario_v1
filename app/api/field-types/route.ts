import { standardsRouter } from "@/modules/standards/router";

export async function GET(request: Request): Promise<Response> {
  return standardsRouter.getFieldTypes(request);
}
