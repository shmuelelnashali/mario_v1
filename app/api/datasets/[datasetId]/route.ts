import { ingestionRouter } from "@/modules/uploads/router";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ datasetId: string }> },
): Promise<Response> {
  const { datasetId } = await ctx.params;
  return ingestionRouter.deleteDataset(request, datasetId);
}
