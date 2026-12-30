/**
 * GET: the Dataset's column mappings (raw column → enrichment column, per table).
 * Docs (Hebrew): docs/enrichment-editing.md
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
  return rulesRouter.listColumnMappings(request, datasetId);
}
