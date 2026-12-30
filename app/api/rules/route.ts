import { rulesRouter } from "@/modules/rules/router";

export async function GET(request: Request): Promise<Response> {
  return rulesRouter.listRules(request);
}

export async function POST(request: Request): Promise<Response> {
  return rulesRouter.createRule(request);
}
