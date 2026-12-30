import { ingestionRouter } from "@/modules/uploads/router";

type Params = { params: Promise<{ batchId: string }> };

export async function GET(
  request: Request,
  context: Params,
): Promise<Response> {
  const { batchId } = await context.params;
  return ingestionRouter.getUploadBatch(request, batchId);
}

export async function DELETE(
  request: Request,
  context: Params,
): Promise<Response> {
  const { batchId } = await context.params;
  return ingestionRouter.deleteUploadBatch(request, batchId);
}
