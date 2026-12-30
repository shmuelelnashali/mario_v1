import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  createTableRouteBodySchema,
  patchTableRouteBodySchema,
} from "../schemas";
import * as service from "../service";

type Scope = { catalogId: string; id: string };

export const tableRouteHandlers = {
  listTableRoutes(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listTableRoutes(request, { catalogId }),
      }),
    );
  },

  createTableRoute(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createTableRouteBodySchema);
      return jsonResponse(
        await service.createTableRoute(request, { catalogId, body }),
        { status: 201 },
      );
    });
  },

  getTableRoute(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getTableRoute(request, scope)),
    );
  },

  patchTableRoute(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchTableRouteBodySchema);
      return jsonResponse(
        await service.patchTableRoute(request, { ...scope, body }),
      );
    });
  },

  deleteTableRoute(request: Request, scope: Scope): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTableRoute(request, scope);
      return jsonResponse({ ok: true });
    });
  },
};
