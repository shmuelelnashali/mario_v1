import { identityRouter } from "@/modules/identity/router";

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ teamId: string; userId: string }> },
): Promise<Response> {
  const { teamId, userId } = await ctx.params;
  return identityRouter.putTeamMember(request, teamId, userId);
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ teamId: string; userId: string }> },
): Promise<Response> {
  const { teamId, userId } = await ctx.params;
  return identityRouter.deleteTeamMember(request, teamId, userId);
}
