import { identityRouter } from "@/modules/identity/router";

export async function DELETE(
  request: Request,
  ctx: {
    params: Promise<{ teamId: string; userId: string; action: string }>;
  },
): Promise<Response> {
  const { teamId, userId, action } = await ctx.params;
  return identityRouter.deleteTeamMemberPermission(request, {
    teamId,
    userId,
    action,
  });
}
