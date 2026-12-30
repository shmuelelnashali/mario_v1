import { rowActionsRouter } from "@/modules/datasets/router";

type RouteContext = {
  params: Promise<{ datasetId: string; rowId: string; fieldKey: string }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId, rowId, fieldKey } = await context.params;
  return rowActionsRouter.patchCell({ request, datasetId, rowId, fieldKey });
}
