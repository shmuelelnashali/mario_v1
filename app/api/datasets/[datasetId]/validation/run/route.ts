/**
 * POST: re-check every row of the Dataset against its validation rules
 * (a tracked Run).
 * Docs (Hebrew): docs/validation.md
 */
import { rulesRouter } from "@/modules/rules/router";

type RouteContext = {
  params: Promise<{ datasetId: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId } = await context.params;
  return rulesRouter.startWorkValidation(request, datasetId);
}
