import { identityRouter } from "@/modules/identity/router";

export async function GET(request: Request): Promise<Response> {
  return identityRouter.listTeams(request);
}

export async function POST(request: Request): Promise<Response> {
  return identityRouter.createTeam(request);
}
