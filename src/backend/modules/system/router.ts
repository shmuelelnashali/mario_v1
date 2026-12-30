import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";

import { getHealth, getReady } from "./service";

export const systemRouter = {
  health(request: Request): Promise<Response> {
    return routeHandler(request, () => jsonResponse(getHealth()));
  },

  ready(request: Request): Promise<Response> {
    return routeHandler(request, async () => jsonResponse(await getReady()));
  },
};
