import { identityRouter } from "@/modules/identity/router";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ userId: string; action: string }> },
): Promise<Response> {
  const { userId, action } = await ctx.params;
  return identityRouter.deleteGlobalPermission(request, userId, action);
}
