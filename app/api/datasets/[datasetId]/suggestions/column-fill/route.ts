/**
 * POST: start filling an enrichment column from a raw column (a tracked Run).
 * Docs (Hebrew): docs/enrichment-editing.md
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
  return rulesRouter.startColumnFill(request, datasetId);
}
