import { identityRouter } from "@/modules/identity/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ userId: string }> },
): Promise<Response> {
  const { userId } = await ctx.params;
  return identityRouter.getUser(request, userId);
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ userId: string }> },
): Promise<Response> {
  const { userId } = await ctx.params;
  return identityRouter.patchUser(request, userId);
}
