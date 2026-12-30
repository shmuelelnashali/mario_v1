import { rulesRouter } from "@/modules/rules/router";

type RouteContext = { params: Promise<{ ruleId: string }> };

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { ruleId } = await context.params;
  return rulesRouter.copyRule(request, ruleId);
}
