import { identityRouter } from "@/modules/identity/router";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ userId: string }> },
): Promise<Response> {
  const { userId } = await ctx.params;
  return identityRouter.revokeUserSessions(request, userId);
}
