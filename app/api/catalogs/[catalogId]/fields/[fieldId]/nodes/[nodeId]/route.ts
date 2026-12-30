import { catalogStandardRouter } from "@/modules/standards/router";

type RouteContext = {
  params: Promise<{
    catalogId: string;
    fieldId: string;
    nodeId: string;
  }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId, nodeId } = await context.params;
  return catalogStandardRouter.patchNode(request, {
    catalogId,
    fieldId,
    nodeId,
  });
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { catalogId, fieldId, nodeId } = await context.params;
  return catalogStandardRouter.deleteNode(request, {
    catalogId,
    fieldId,
    nodeId,
  });
}
