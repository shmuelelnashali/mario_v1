import { ingestionRouter } from "@/modules/uploads/router";

type Params = { params: Promise<{ uploadId: string }> };

export async function POST(
  request: Request,
  context: Params,
): Promise<Response> {
  const { uploadId } = await context.params;
  return ingestionRouter.inspect(request, uploadId);
}
