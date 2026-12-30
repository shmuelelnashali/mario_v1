import { rulesRouter } from "@/modules/rules/router";

type RouteContext = { params: Promise<{ catalogId: string; id: string }> };

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, id } = await context.params;
  return rulesRouter.getFieldRule(request, { catalogId, id });
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, id } = await context.params;
  return rulesRouter.patchFieldRule(request, { catalogId, id });
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, id } = await context.params;
  return rulesRouter.deleteFieldRule(request, { catalogId, id });
}
