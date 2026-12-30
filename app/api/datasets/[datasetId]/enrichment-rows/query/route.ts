import { datasetViewRouter } from "@/modules/datasets/router";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
): Promise<Response> {
  const { datasetId } = await ctx.params;
  return datasetViewRouter.queryEnrichmentRows(request, datasetId);
}
