import { catalogsRouter } from "@/modules/catalog/router";

type Ctx = { params: Promise<{ catalogId: string }> };

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId } = await ctx.params;
  return catalogsRouter.getCatalog(request, catalogId);
}

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId } = await ctx.params;
  return catalogsRouter.patchCatalog(request, catalogId);
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId } = await ctx.params;
  return catalogsRouter.deleteEmptyCatalog(request, catalogId);
}
