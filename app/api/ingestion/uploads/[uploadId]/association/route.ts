import { ingestionRouter } from "@/modules/uploads/router";

type Params = { params: Promise<{ uploadId: string }> };

export async function PUT(
  request: Request,
  context: Params,
): Promise<Response> {
  const { uploadId } = await context.params;
  return ingestionRouter.association(request, uploadId);
}
