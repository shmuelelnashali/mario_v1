import { publishingRouter } from "@/modules/publishing/router";

type Params = { params: Promise<{ datasetId: string }> };

export async function GET(
  request: Request,
  context: Params,
): Promise<Response> {
  const { datasetId } = await context.params;
  return publishingRouter.list(request, datasetId);
}
