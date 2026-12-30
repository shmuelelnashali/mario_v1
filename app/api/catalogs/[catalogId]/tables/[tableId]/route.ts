import { catalogsRouter } from "@/modules/catalog/router";

type Ctx = { params: Promise<{ catalogId: string; tableId: string }> };

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId, tableId } = await ctx.params;
  return catalogsRouter.patchTable(request, catalogId, tableId);
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId, tableId } = await ctx.params;
  return catalogsRouter.archiveTable(request, catalogId, tableId);
}
