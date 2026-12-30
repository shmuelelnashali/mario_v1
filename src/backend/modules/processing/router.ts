import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";

import { getTransformList } from "./service";

export const processingRouter = {
  listTransforms(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await getTransformList(request)),
    );
  },
};
