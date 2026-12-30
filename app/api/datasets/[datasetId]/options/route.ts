import { rowActionsRouter } from "@/modules/datasets/router";

type RouteContext = {
  params: Promise<{ datasetId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId } = await context.params;
  return rowActionsRouter.options(request, datasetId);
}
