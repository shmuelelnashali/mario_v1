import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";

import { featureIdSchema, identifyFeatureBodySchema } from "../schemas";
import * as service from "../service";

export const tilesRouter = {
  identifyFeature(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, identifyFeatureBodySchema);
      return jsonResponse(
        await service.identifyDatasetFeature(request, datasetId, body),
      );
    });
  },

  getFeature(
    request: Request,
    datasetId: string,
    marioId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const id = parseWithSchema(featureIdSchema, marioId);
      return jsonResponse(
        await service.getDatasetFeature(request, datasetId, id),
      );
    });
  },
};
