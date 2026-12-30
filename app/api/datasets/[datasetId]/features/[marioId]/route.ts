import { tilesRouter } from "@/modules/datasets/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ datasetId: string; marioId: string }> },
): Promise<Response> {
  const { datasetId, marioId } = await ctx.params;
  return tilesRouter.getFeature(request, datasetId, marioId);
}
