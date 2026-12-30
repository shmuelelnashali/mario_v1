import { identityRouter } from "@/modules/identity/router";

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ userId: string }> },
): Promise<Response> {
  const { userId } = await ctx.params;
  return identityRouter.putGlobalPermission(request, userId);
}
