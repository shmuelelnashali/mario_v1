import { rowActionsRouter } from "@/modules/datasets/router";

type RouteContext = {
  params: Promise<{ datasetId: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId } = await context.params;
  return rowActionsRouter.duplicateLineEnd(request, datasetId);
}
