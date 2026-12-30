import { ingestionRouter } from "@/modules/uploads/router";

type Params = { params: Promise<{ uploadId: string }> };

export async function GET(
  request: Request,
  context: Params,
): Promise<Response> {
  const { uploadId } = await context.params;
  return ingestionRouter.getUpload(request, uploadId);
}

export async function DELETE(
  request: Request,
  context: Params,
): Promise<Response> {
  const { uploadId } = await context.params;
  return ingestionRouter.discardUpload(request, uploadId);
}
