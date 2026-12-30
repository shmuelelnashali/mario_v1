import { identityRouter } from "@/modules/identity/router";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ teamId: string }> },
): Promise<Response> {
  const { teamId } = await ctx.params;
  return identityRouter.listTeamCatalogs(request, teamId);
}
