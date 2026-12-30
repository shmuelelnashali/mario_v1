import { rulesRouter } from "@/modules/rules/router";

type RouteContext = { params: Promise<{ ruleId: string }> };

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { ruleId } = await context.params;
  return rulesRouter.getRule(request, ruleId);
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { ruleId } = await context.params;
  return rulesRouter.patchRule(request, ruleId);
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { ruleId } = await context.params;
  return rulesRouter.deleteRule(request, ruleId);
}
