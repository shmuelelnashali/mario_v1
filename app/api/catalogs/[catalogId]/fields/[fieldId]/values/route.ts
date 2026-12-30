import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{ catalogId: string; fieldId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId } = await context.params;
  return catalogStandardRouter.listValues(request, {
    catalogId,
    fieldId,
  });
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId } = await context.params;
  return catalogStandardRouter.createValue(request, {
    catalogId,
    fieldId,
  });
}
