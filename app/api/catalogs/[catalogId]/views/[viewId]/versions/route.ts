import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{ catalogId: string; viewId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const params = await context.params;
  return catalogStandardRouter.listVersions(request, params);
}
