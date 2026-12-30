import { identityRouter } from "@/modules/identity/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ teamId: string }> },
): Promise<Response> {
  const { teamId } = await ctx.params;
  return identityRouter.getTeam(request, teamId);
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ teamId: string }> },
): Promise<Response> {
  const { teamId } = await ctx.params;
  return identityRouter.patchTeam(request, teamId);
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ teamId: string }> },
): Promise<Response> {
  const { teamId } = await ctx.params;
  return identityRouter.deleteTeam(request, teamId);
}
