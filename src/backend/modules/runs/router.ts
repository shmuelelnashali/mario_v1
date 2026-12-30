import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";

import * as service from "./service";

export const runsRouter = {
  get(request: Request, runId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getRun(request, runId)),
    );
  },

  cancel(request: Request, runId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.cancelRun(request, runId)),
    );
  },

  events(request: Request, runId: string): Promise<Response> {
    return routeHandler(request, () => service.streamRunEvents(request, runId));
  },
};
