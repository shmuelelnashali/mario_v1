import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{ catalogId: string }>;
};

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId } = await context.params;
  return catalogStandardRouter.listFields(request, catalogId);
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId } = await context.params;
  return catalogStandardRouter.createField(request, catalogId);
}
