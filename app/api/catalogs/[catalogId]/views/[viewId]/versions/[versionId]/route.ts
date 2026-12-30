import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{ catalogId: string; viewId: string; versionId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const params = await context.params;
  return catalogStandardRouter.getVersion(request, params);
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const params = await context.params;
  return catalogStandardRouter.deleteVersion(request, params);
}
