import { rulesRouter } from "@/modules/rules/router";

type RouteContext = { params: Promise<{ catalogId: string }> };

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId } = await context.params;
  return rulesRouter.listTableRoutes(request, catalogId);
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId } = await context.params;
  return rulesRouter.createTableRoute(request, catalogId);
}
