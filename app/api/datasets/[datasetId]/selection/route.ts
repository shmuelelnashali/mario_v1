import { datasetViewRouter } from "@/modules/datasets/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
): Promise<Response> {
  const { datasetId } = await ctx.params;
  return datasetViewRouter.getSelection(request, datasetId);
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
): Promise<Response> {
  const { datasetId } = await ctx.params;
  return datasetViewRouter.clearSelection(request, datasetId);
}
