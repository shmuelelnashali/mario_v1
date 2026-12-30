import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import { createMapViewBodySchema } from "../schemas";
import * as service from "../service";

export const mapViewsRouter = {
  createMapView(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createMapViewBodySchema);
      return jsonResponse(
        await service.createDatasetMapView(request, datasetId, body),
      );
    });
  },
};
