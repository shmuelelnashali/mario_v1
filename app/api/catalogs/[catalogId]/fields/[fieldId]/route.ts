import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{ catalogId: string; fieldId: string }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId } = await context.params;
  return catalogStandardRouter.patchField(request, {
    catalogId,
    fieldId,
  });
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId } = await context.params;
  return catalogStandardRouter.deleteField(request, {
    catalogId,
    fieldId,
  });
}
