import { catalogsRouter } from "@/modules/catalog/router";

type Ctx = { params: Promise<{ catalogId: string }> };

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId } = await ctx.params;
  return catalogsRouter.listTables(request, catalogId);
}

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { catalogId } = await ctx.params;
  return catalogsRouter.createTable(request, catalogId);
}
