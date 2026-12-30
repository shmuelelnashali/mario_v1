import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{
    catalogId: string;
    fieldId: string;
    valueId: string;
  }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId, valueId } = await context.params;
  return catalogStandardRouter.patchValue(request, {
    catalogId,
    fieldId,
    valueId,
  });
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId, valueId } = await context.params;
  return catalogStandardRouter.deleteValue(request, {
    catalogId,
    fieldId,
    valueId,
  });
}
