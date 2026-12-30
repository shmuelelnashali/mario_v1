import { identityRouter } from "@/modules/identity/router";

export async function PUT(
  request: Request,
  ctx: { params: Promise<{ teamId: string; catalogId: string }> },
): Promise<Response> {
  const { teamId, catalogId } = await ctx.params;
  return identityRouter.putTeamCatalog(request, teamId, catalogId);
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ teamId: string; catalogId: string }> },
): Promise<Response> {
  const { teamId, catalogId } = await ctx.params;
  return identityRouter.deleteTeamCatalog(request, teamId, catalogId);
}
