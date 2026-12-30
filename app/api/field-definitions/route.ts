import { standardsRouter } from "@/modules/standards/router";

export async function GET(request: Request): Promise<Response> {
  return standardsRouter.listFieldDefinitions(request);
}

export async function POST(request: Request): Promise<Response> {
  return standardsRouter.createFieldDefinition(request);
}
