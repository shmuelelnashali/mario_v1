import { rulesRouter } from "@/modules/rules/router";

type RouteContext = {
  params: Promise<{ datasetId: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId } = await context.params;
  return rulesRouter.startRun(request, datasetId, "column_suggestion");
}
