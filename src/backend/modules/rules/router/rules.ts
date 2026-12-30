import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";

import {
  createRuleBodySchema,
  patchRuleBodySchema,
  ruleActionSchema,
} from "../schemas";
import * as service from "../service";

export const ruleHandlers = {
  listRules(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const raw = new URL(request.url).searchParams.get("action");
      const action = raw ? parseWithSchema(ruleActionSchema, raw) : undefined;
      return jsonResponse({
        items: await service.listRules(request, { action }),
      });
    });
  },

  createRule(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createRuleBodySchema);
      const { rule, isCreated } = await service.createRule(request, body);
      return jsonResponse(rule, { status: isCreated ? 201 : 200 });
    });
  },

  getRule(request: Request, ruleId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getRule(request, ruleId)),
    );
  },

  patchRule(request: Request, ruleId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchRuleBodySchema);
      return jsonResponse(await service.patchRule(request, ruleId, body));
    });
  },

  deleteRule(request: Request, ruleId: string): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteRule(request, ruleId);
      return jsonResponse({ ok: true });
    });
  },

  copyRule(request: Request, ruleId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.copyRule(request, ruleId), { status: 201 }),
    );
  },
};
