/**
 * GET: whether the validation results stored on the Dataset's work rows match
 * its catalog's current rules (the processing page re-checks when they do not).
 * Docs (Hebrew): docs/validation.md
 */
import { rulesRouter } from "@/modules/rules/router";

type RouteContext = {
  params: Promise<{ datasetId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { datasetId } = await context.params;
  return rulesRouter.workValidationState(request, datasetId);
}
