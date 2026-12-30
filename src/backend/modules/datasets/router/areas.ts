import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";

import { areaIdSchema, createAreaBodySchema } from "../schemas";
import * as service from "../service";

export const areasRouter = {
  createArea(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createAreaBodySchema);
      return jsonResponse(
        await service.createDatasetArea(request, datasetId, body),
      );
    });
  },

  getArea(
    request: Request,
    datasetId: string,
    areaId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const id = parseWithSchema(areaIdSchema, areaId);
      return jsonResponse(await service.getDatasetArea(request, datasetId, id));
    });
  },
};
