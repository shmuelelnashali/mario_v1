import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";

import {
  createFieldRuleBodySchema,
  patchFieldRuleBodySchema,
  ruleActionSchema,
} from "../schemas";
import * as service from "../service";

type Scope = { catalogId: string; id: string };

export const fieldRuleHandlers = {
  listFieldRules(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const params = new URL(request.url).searchParams;
      const action = params.get("action");
      return jsonResponse({
        items: await service.listFieldRules(request, {
          catalogId,
          action: action
            ? parseWithSchema(ruleActionSchema, action)
            : undefined,
          catalogTableId: params.get("table_id") || undefined,
          tableFieldId: params.get("table_field_id") || undefined,
        }),
      });
    });
  },

  createFieldRule(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createFieldRuleBodySchema);
      return jsonResponse(
        await service.createFieldRule(request, { catalogId, body }),
        { status: 201 },
      );
    });
  },

  getFieldRule(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getFieldRule(request, scope)),
    );
  },

  patchFieldRule(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchFieldRuleBodySchema);
      return jsonResponse(
        await service.patchFieldRule(request, { ...scope, body }),
      );
    });
  },

  deleteFieldRule(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteFieldRule(request, scope);
      return jsonResponse({ ok: true });
    });
  },
};
