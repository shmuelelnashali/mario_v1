import { catalogsRouter } from "@/modules/catalog/router";

export async function GET(request: Request): Promise<Response> {
  return catalogsRouter.listCatalogs(request);
}

export async function POST(request: Request): Promise<Response> {
  return catalogsRouter.createCatalog(request);
}
