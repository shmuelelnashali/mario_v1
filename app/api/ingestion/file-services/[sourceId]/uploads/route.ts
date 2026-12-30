import { ingestionRouter } from "@/modules/uploads/router";

type Params = { params: Promise<{ sourceId: string }> };

export async function POST(
  request: Request,
  context: Params,
): Promise<Response> {
  const { sourceId } = await context.params;
  return ingestionRouter.createFileServiceUploads(request, sourceId);
}
