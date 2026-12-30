import { areasRouter } from "@/modules/datasets/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ datasetId: string; areaId: string }> },
): Promise<Response> {
  const { datasetId, areaId } = await ctx.params;
  return areasRouter.getArea(request, datasetId, areaId);
}
