import { runsRouter } from "@/modules/runs/router";

type Params = { params: Promise<{ runId: string }> };

export async function POST(
  request: Request,
  context: Params,
): Promise<Response> {
  const { runId } = await context.params;
  return runsRouter.cancel(request, runId);
}
